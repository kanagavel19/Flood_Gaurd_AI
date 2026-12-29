(() => {
  const $ = id => document.getElementById(id);
  const storageKey = "floodguard-local-relief-demo-v2";
  const statuses = {
    received:"Request received",
    coordinator_reviewing:"Coordinator reviewing",
    helper_assigned:"Helper assigned",
    en_route:"Helper en route",
    at_shelter:"Arrived at hub",
    closed:"Closed"
  };
  let activeRole = "user";
  let state = createInitialState();

  function createInitialState() {
    return {
      shelters:[
        {id:"sample-hub-adyar",name:"Sample evacuation hub · Adyar",area:"Adyar, Chennai",latitude:13.0067,longitude:80.2575,is_demo:true,source_note:"Fictional demo location; not a verified shelter"},
        {id:"sample-hub-egmore",name:"Sample evacuation hub · Egmore",area:"Egmore, Chennai",latitude:13.0732,longitude:80.2609,is_demo:true,source_note:"Fictional demo location; not a verified shelter"},
        {id:"sample-hub-anna-nagar",name:"Sample evacuation hub · Anna Nagar",area:"Anna Nagar, Chennai",latitude:13.085,longitude:80.2101,is_demo:true,source_note:"Fictional demo location; not a verified shelter"}
      ],
      supplies:[
        {id:"sample-water",name:"Demo drinking-water packs",category:"Water",quantity:20,area:"Sample pickup · T. Nagar",latitude:13.0418,longitude:80.2337,is_demo:true,source_note:"Fictional demo inventory; verify before travel"},
        {id:"sample-meal-kits",name:"Demo meal kits",category:"Food",quantity:12,area:"Sample pickup · Egmore",latitude:13.0732,longitude:80.2609,is_demo:true,source_note:"Fictional demo inventory; verify before travel"},
        {id:"sample-first-aid",name:"Demo first-aid kits",category:"Medical",quantity:8,area:"Sample pickup · Anna Nagar",latitude:13.085,longitude:80.2101,is_demo:true,source_note:"Fictional demo inventory; verify before travel"}
      ],
      requests:[]
    };
  }

  function setFeedback(message, isError) {
    const feedback = $("reliefFeedback");
    feedback.textContent = message;
    feedback.classList.toggle("is-error", Boolean(isError));
  }

  function setStorageStatus(message, isError) {
    const status = $("reliefStorageStatus");
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
  }

  function isValidState(value) {
    return value &&
      Array.isArray(value.shelters) &&
      value.shelters.every(item => item && typeof item.id === "string" && typeof item.name === "string" && typeof item.area === "string") &&
      Array.isArray(value.supplies) &&
      value.supplies.every(item => item && typeof item.id === "string" && typeof item.name === "string" && Number.isFinite(Number(item.quantity))) &&
      Array.isArray(value.requests) &&
      value.requests.every(item => item && typeof item.id === "string" && typeof item.user_id === "string" && typeof item.status === "string");
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === null) return createInitialState();
      const parsed = JSON.parse(saved);
      if (!isValidState(parsed)) throw new Error("Saved demo data has an unexpected format.");
      return parsed;
    } catch (error) {
      setFeedback("Could not load saved demo data: " + error.message + " Sample data is shown for this session; saved data was not changed.", true);
      setStorageStatus("Local storage unavailable", true);
      return createInitialState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      setStorageStatus("Saved in this browser · not shared");
      return true;
    } catch (error) {
      setStorageStatus("Could not save in this browser", true);
      setFeedback("Your changes are only in this tab because browser storage failed: " + error.message, true);
      return false;
    }
  }

  function makeId(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, character => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[character]);
  }

  function mapLink(latitude, longitude, label) {
    const latValue = Number(latitude);
    const lonValue = Number(longitude);
    if (!Number.isFinite(latValue) || latValue < -90 || latValue > 90 ||
      !Number.isFinite(lonValue) || lonValue < -180 || lonValue > 180) return "";
    const lat = latValue.toFixed(5);
    const lon = lonValue.toFixed(5);
    const url = "https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lon + "#map=16/" + lat + "/" + lon;
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${escapeHtml(label || "Open map")} ↗</a>`;
  }

  function readCoordinates(form) {
    const latitude = form.elements.latitude.value.trim();
    const longitude = form.elements.longitude.value.trim();
    if (!latitude && !longitude) return null;
    if (!latitude || !longitude) throw new Error("Enter both latitude and longitude, or leave both blank.");
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      throw new Error("Enter valid coordinates (latitude -90 to 90, longitude -180 to 180).");
    }
    return {latitude:lat,longitude:lon};
  }

  function formCoordinates() {
    const latitude = $("helpLatitude").value.trim();
    const longitude = $("helpLongitude").value.trim();
    if (!latitude || !longitude) return null;
    const lat = Number(latitude);
    const lon = Number(longitude);
    return Number.isFinite(lat) && Number.isFinite(lon) ? {latitude:lat,longitude:lon} : null;
  }

  function distanceKm(start, end) {
    const radians = degrees => degrees * Math.PI / 180;
    const dLat = radians(Number(end.latitude) - start.latitude);
    const dLon = radians(Number(end.longitude) - start.longitude);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(start.latitude)) * Math.cos(radians(Number(end.latitude))) * Math.sin(dLon / 2) ** 2;
    const bounded = Math.min(1, Math.max(0, a));
    return 6371 * 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
  }

  function availableUnits(supplyId, excludedRequestId) {
    const supply = state.supplies.find(item => item.id === supplyId);
    if (!supply) return 0;
    const reserved = state.requests.filter(request =>
      request.supply_id === supplyId &&
      request.id !== excludedRequestId &&
      request.status !== "closed"
    ).length;
    return Math.max(0, Number(supply.quantity) - reserved);
  }

  function shelterOptions(selectedId) {
    return `<option value="">No hub assigned</option>` + state.shelters.map(shelter =>
      `<option value="${escapeHtml(shelter.id)}" ${shelter.id === selectedId ? "selected" : ""}>${escapeHtml(shelter.name)}</option>`
    ).join("");
  }

  function supplyOptions(selectedId, requestId) {
    return `<option value="">No supply assigned</option>` + state.supplies.map(supply => {
      const available = availableUnits(supply.id, requestId);
      const unavailable = available < 1 && supply.id !== selectedId;
      return `<option value="${escapeHtml(supply.id)}" ${supply.id === selectedId ? "selected" : ""} ${unavailable ? "disabled" : ""}>${escapeHtml(supply.name)} · ${available} available</option>`;
    }).join("");
  }

  function renderShelters() {
    const coordinates = formCoordinates();
    const shelterSelect = $("preferredShelter");
    const previousSelection = shelterSelect.value;
    shelterSelect.innerHTML = `<option value="">No preference</option>` + state.shelters.map(shelter =>
      `<option value="${escapeHtml(shelter.id)}" ${shelter.id === previousSelection ? "selected" : ""}>${escapeHtml(shelter.name)}</option>`
    ).join("");
    const shelters = state.shelters.slice().sort((a, b) => {
      if (!coordinates) return 0;
      return distanceKm(coordinates, a) - distanceKm(coordinates, b);
    });
    $("reliefShelterList").innerHTML = shelters.length ? shelters.map(shelter => {
      const distance = coordinates ? `<span class="relief-pill">~${distanceKm(coordinates, shelter).toFixed(1)} km away</span>` : "";
      const source = shelter.source_note ? `<p>${escapeHtml(shelter.source_note)}</p>` : "";
      return `<article class="relief-item">
        <div class="relief-item-top"><strong>${escapeHtml(shelter.name)}</strong><span class="relief-pill">Demo · unverified</span></div>
        <p>${escapeHtml(shelter.area)}</p>${source}${distance}
        <div class="relief-links">${mapLink(shelter.latitude, shelter.longitude, "View location")}</div>
        <button type="button" class="relief-pick-hub" data-hub-id="${escapeHtml(shelter.id)}">Select as preferred destination</button>
      </article>`;
    }).join("") : `<div class="relief-empty">No sample hubs are listed.</div>`;
  }

  function renderSupplies(targetId, adminView) {
    const target = $(targetId);
    target.innerHTML = state.supplies.length ? state.supplies.map(supply => {
      const available = availableUnits(supply.id);
      const stockEditor = adminView ? `<form class="relief-stock-form" data-supply-id="${escapeHtml(supply.id)}">
        <label>Total units<input name="quantity" type="number" min="${state.requests.filter(request => request.supply_id === supply.id && request.status !== "closed").length}" max="10000" step="1" value="${Number(supply.quantity)}" required></label>
        <button type="submit">Update stock</button>
      </form>` : "";
      const source = supply.source_note ? `<p>${escapeHtml(supply.source_note)}</p>` : "";
      return `<article class="relief-item">
        <div class="relief-item-top"><strong>${escapeHtml(supply.name)}</strong><span class="relief-pill">${available} available · Demo</span></div>
        <p>${escapeHtml(supply.category)} · ${escapeHtml(supply.area)}</p>${source}
        <div class="relief-links">${mapLink(supply.latitude, supply.longitude, "View pickup point")}</div>
        ${stockEditor}
      </article>`;
    }).join("") : `<div class="relief-empty">No demo supply points are listed.</div>`;
  }

  function statusClass(status) {
    return statuses[status] ? status : "received";
  }

  function requestLocation(request) {
    const hasCoordinates = request.latitude != null && request.longitude != null;
    const coordinates = hasCoordinates
      ? `${Number(request.latitude).toFixed(5)}, ${Number(request.longitude).toFixed(5)}`
      : "No coordinates provided";
    const locationMap = hasCoordinates ? mapLink(request.latitude, request.longitude, "Open request location") : "";
    return `<p>Reported area: ${escapeHtml(request.area)} · ${coordinates}</p>${locationMap ? `<div class="relief-links">${locationMap}</div>` : ""}`;
  }

  function requestTime(timestamp) {
    const time = new Date(timestamp);
    return Number.isNaN(time.getTime()) ? "time unavailable" : time.toLocaleString();
  }

  function renderUserRequests() {
    const requests = state.requests
      .filter(request => request.user_id === "local-resident")
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    $("reliefUserRequests").innerHTML = requests.length ? requests.map(request => {
      const shelter = state.shelters.find(item => item.id === request.shelter_id);
      const supply = state.supplies.find(item => item.id === request.supply_id);
      const destination = shelter ? `<p>Assigned destination: ${escapeHtml(shelter.name)} · ${escapeHtml(shelter.area)}</p><div class="relief-links">${mapLink(shelter.latitude, shelter.longitude, "View destination")}</div>` : "";
      const allocated = supply ? `<p>Assigned supply: ${escapeHtml(supply.name)} · pickup at ${escapeHtml(supply.area)}</p><div class="relief-links">${mapLink(supply.latitude, supply.longitude, "View pickup point")}</div>` : "";
      const status = statuses[request.status] || statuses.received;
      return `<article class="relief-item relief-request-card ${request.urgency === "urgent" ? "urgent-request" : ""}">
        <div class="relief-item-top"><strong>${escapeHtml(request.need_type)} · ${escapeHtml(request.urgency)} priority</strong><span class="relief-pill ${statusClass(request.status)}">${status}</span></div>
        <p>Demo request ${escapeHtml(request.id)} · updated ${escapeHtml(requestTime(request.updated_at))}</p>
        ${requestLocation(request)}${destination}${allocated}
      </article>`;
    }).join("") : `<div class="relief-empty">No demo requests in this browser. Submitting here does not contact responders.</div>`;
  }

  function renderAdminRequests() {
    const requests = state.requests.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    $("reliefAdminRequests").innerHTML = requests.length ? requests.map(request => `
      <article class="relief-item relief-request-card ${request.urgency === "urgent" ? "urgent-request" : ""}">
        <div class="relief-item-top"><strong>Local demo resident · ${escapeHtml(request.need_type)}</strong><span class="relief-pill ${statusClass(request.status)}">${escapeHtml(statuses[request.status] || statuses.received)}</span></div>
        <p>${escapeHtml(request.urgency)} priority · ${escapeHtml(request.area)} · created ${escapeHtml(requestTime(request.created_at))}</p>
        ${requestLocation(request)}
        <form class="relief-admin-form" data-request-id="${escapeHtml(request.id)}">
          <label>Status
            <select name="status">${Object.entries(statuses).map(([value,label]) =>
              `<option value="${value}" ${request.status === value ? "selected" : ""}>${label}</option>`
            ).join("")}</select>
          </label>
          <label>Destination
            <select name="shelterId">${shelterOptions(request.shelter_id)}</select>
          </label>
          <label>Supply
            <select name="supplyId">${supplyOptions(request.supply_id, request.id)}</select>
          </label>
          <button type="submit" class="relief-primary">Save demo update</button>
        </form>
      </article>
    `).join("") : `<div class="relief-empty">No local demo requests yet.</div>`;
  }

  function renderWorkspace() {
    const isResident = activeRole === "user";
    $("reliefWorkspace").hidden = false;
    $("userWorkspace").hidden = !isResident;
    $("adminWorkspace").hidden = isResident;
    $("reliefSessionRole").textContent = isResident ? "Resident view (demo)" : "Coordinator view (demo)";
    $("reliefSwitchRole").textContent = isResident ? "Switch to coordinator view" : "Switch to resident view";
    renderShelters();
    renderSupplies("reliefUserSupplies", false);
    renderUserRequests();
    if (!isResident) {
      renderSupplies("reliefAdminSupplies", true);
      renderAdminRequests();
    }
  }

  function useDeviceLocation(latitudeId, longitudeId, areaInput) {
    if (!navigator.geolocation) {
      setFeedback("This browser does not support device location.", true);
      return;
    }
    setFeedback("Requesting location permission…");
    navigator.geolocation.getCurrentPosition(position => {
      $(latitudeId).value = position.coords.latitude.toFixed(5);
      $(longitudeId).value = position.coords.longitude.toFixed(5);
      if (areaInput && !areaInput.value.trim()) areaInput.value = "Current device location";
      renderShelters();
      setFeedback("Coordinates added to this local demo form. Nothing is sent to a coordinator.");
    }, error => {
      setFeedback("Could not access device location: " + error.message, true);
    }, {enableHighAccuracy:false,timeout:10000,maximumAge:60000});
  }

  $("reliefSwitchRole").addEventListener("click", () => {
    activeRole = activeRole === "user" ? "admin" : "user";
    renderWorkspace();
    setFeedback(activeRole === "user"
      ? "Resident demo view selected."
      : "Coordinator demo view selected. This view is not protected and is not a real admin account.");
  });

  $("reliefResetDemo").addEventListener("click", () => {
    if (!window.confirm("Reset this browser's demo requests and supply changes to the fictional sample data?")) return;
    const previousState = state;
    const previousRole = activeRole;
    state = createInitialState();
    activeRole = "user";
    if (!saveState()) {
      state = previousState;
      activeRole = previousRole;
      renderWorkspace();
      return;
    }
    renderWorkspace();
    setFeedback("Local demo data reset to fictional sample records.");
  });

  $("helpUseLocation").addEventListener("click", () => {
    useDeviceLocation("helpLatitude","helpLongitude",$("helpRequestForm").elements.area);
  });
  $("supplyUseLocation").addEventListener("click", () => {
    useDeviceLocation("supplyLatitude","supplyLongitude",$("supplyForm").elements.area);
  });
  $("helpLatitude").addEventListener("input", renderShelters);
  $("helpLongitude").addEventListener("input", renderShelters);

  $("reliefShelterList").addEventListener("click", event => {
    const button = event.target.closest(".relief-pick-hub");
    if (!button) return;
    $("preferredShelter").value = button.dataset.hubId;
    setFeedback("Preferred sample hub selected. Verify actual safety and availability with local authorities.");
  });

  $("helpRequestForm").addEventListener("submit", event => {
    event.preventDefault();
    if (activeRole !== "user") return;
    const form = event.currentTarget;
    const area = form.elements.area.value.trim();
    if (!area) {
      setFeedback("Enter an area or approximate location for the demo request.", true);
      return;
    }
    if (!form.elements.locationConsent.checked) {
      setFeedback("Confirm you understand this local demo does not contact responders.", true);
      return;
    }
    let coordinates;
    try {
      coordinates = readCoordinates(form);
    } catch (error) {
      setFeedback(error.message, true);
      return;
    }
    const timestamp = new Date().toISOString();
    const request = {
      id:makeId("request"),
      user_id:"local-resident",
      display_name:"Local demo resident",
      need_type:form.elements.needType.value,
      urgency:form.elements.urgency.value,
      area,
      latitude:coordinates ? coordinates.latitude : null,
      longitude:coordinates ? coordinates.longitude : null,
      shelter_id:form.elements.shelterId.value || null,
      supply_id:null,
      status:"received",
      created_at:timestamp,
      updated_at:timestamp
    };
    state.requests.unshift(request);
    if (!saveState()) {
      state.requests.shift();
      return;
    }
    form.reset();
    renderWorkspace();
    setFeedback("Demo request saved in this browser only. No coordinator or emergency service was notified.");
  });

  $("supplyForm").addEventListener("submit", event => {
    event.preventDefault();
    if (activeRole !== "admin") return;
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    const area = form.elements.area.value.trim();
    const quantity = Number(form.elements.quantity.value);
    if (!name || !area || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      setFeedback("Enter a supply name, pickup location, and whole-number quantity from 1 to 10,000.", true);
      return;
    }
    let coordinates;
    try {
      coordinates = readCoordinates(form);
    } catch (error) {
      setFeedback(error.message, true);
      return;
    }
    if (!coordinates) {
      setFeedback("Supply points need both coordinates.", true);
      return;
    }
    const supply = {
      id:makeId("supply"),
      name,
      category:form.elements.category.value,
      quantity,
      area,
      latitude:coordinates.latitude,
      longitude:coordinates.longitude,
      is_demo:true,
      source_note:"Local demo entry; not verified and not shared"
    };
    state.supplies.push(supply);
    if (!saveState()) {
      state.supplies.pop();
      return;
    }
    form.reset();
    renderWorkspace();
    setFeedback("Supply point added to this browser's demo inventory only.");
  });

  $("reliefAdminSupplies").addEventListener("submit", event => {
    const form = event.target.closest(".relief-stock-form");
    if (!form) return;
    event.preventDefault();
    if (activeRole !== "admin") return;
    const quantity = Number(form.elements.quantity.value);
    const supply = state.supplies.find(item => item.id === form.dataset.supplyId);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 10000 || !supply) {
      setFeedback("Enter a valid whole-number stock count from 0 to 10,000.", true);
      return;
    }
    const reserved = state.requests.filter(request => request.supply_id === supply.id && request.status !== "closed").length;
    if (quantity < reserved) {
      setFeedback("Stock cannot be lower than the " + reserved + " active demo assignment(s).", true);
      return;
    }
    const previousQuantity = supply.quantity;
    supply.quantity = quantity;
    if (!saveState()) {
      supply.quantity = previousQuantity;
      renderWorkspace();
      return;
    }
    renderWorkspace();
    setFeedback("Demo stock count updated in this browser only.");
  });

  $("reliefAdminRequests").addEventListener("submit", event => {
    const form = event.target.closest(".relief-admin-form");
    if (!form) return;
    event.preventDefault();
    if (activeRole !== "admin") return;
    const request = state.requests.find(item => item.id === form.dataset.requestId);
    const status = form.elements.status.value;
    const supplyId = form.elements.supplyId.value || null;
    if (!request || !Object.prototype.hasOwnProperty.call(statuses, status)) {
      setFeedback("That demo request or status is invalid.", true);
      return;
    }
    if (supplyId && status !== "closed" && availableUnits(supplyId, request.id) < 1) {
      setFeedback("No unreserved demo units are available at that supply point.", true);
      return;
    }
    const previous = {
      status:request.status,
      shelter_id:request.shelter_id,
      supply_id:request.supply_id,
      updated_at:request.updated_at
    };
    request.status = status;
    request.shelter_id = form.elements.shelterId.value || null;
    request.supply_id = supplyId;
    request.updated_at = new Date().toISOString();
    if (!saveState()) {
      Object.assign(request, previous);
      renderWorkspace();
      return;
    }
    renderWorkspace();
    setFeedback("Coordinator demo update saved in this browser only; nobody was notified.");
  });

  $("helpRequestForm").addEventListener("reset", () => {
    window.setTimeout(renderShelters, 0);
  });

  state = loadState();
  renderWorkspace();
})();

const $ = id => document.getElementById(id);
let current = {name:"Chennai, India",lat:13.0827,lon:80.2707};
let rainChart, riverChart;
const loadingStartedAt = Date.now();
let initialLoadingDismissed = false;
let thunderEnabled = false;
let thunderAudioContext = null;
const weatherCodes = {0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Depositing rime fog",51:"Light drizzle",53:"Moderate drizzle",55:"Dense drizzle",61:"Slight rain",63:"Moderate rain",65:"Heavy rain",71:"Slight snow",73:"Moderate snow",75:"Heavy snow",80:"Rain showers",81:"Moderate showers",82:"Violent showers",95:"Thunderstorm"};
const fmt = n => Number.isFinite(Number(n)) ? Number(n).toFixed(1) : "—";
function setNotice(msg){$("dataNotice").lastElementChild.textContent=msg;}
function dismissInitialLoading(){
  if(initialLoadingDismissed)return;
  initialLoadingDismissed=true;
  const screen=$("loadingScreen");
  if(!screen)return;
  const delay=Math.max(0,1800-(Date.now()-loadingStartedAt));
  setTimeout(()=>{
    screen.classList.add("is-hidden");
    screen.setAttribute("aria-hidden","true");
    setTimeout(()=>screen.remove(),500);
  },delay);
}
function updateThunderButton(){
  const button=$("thunderToggle");
  button.textContent=thunderEnabled?"🔊":"🔇";
  button.title=thunderEnabled?"Disable thunder sound":"Enable thunder sound";
  button.setAttribute("aria-label",button.title);
  button.setAttribute("aria-pressed",String(thunderEnabled));
}
function playThunder(){
  if(!thunderEnabled||!thunderAudioContext||thunderAudioContext.state!=="running")return;
  const context=thunderAudioContext;
  const duration=3.4;
  const buffer=context.createBuffer(1,Math.floor(context.sampleRate*duration),context.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++){
    samples[i]=(Math.random()*2-1)*Math.pow(1-i/samples.length,.65);
  }
  const source=context.createBufferSource();
  const filter=context.createBiquadFilter();
  const volume=context.createGain();
  const start=context.currentTime;
  source.buffer=buffer;
  filter.type="lowpass";
  filter.frequency.setValueAtTime(180,start);
  filter.frequency.exponentialRampToValueAtTime(55,start+duration);
  volume.gain.setValueAtTime(.0001,start);
  volume.gain.exponentialRampToValueAtTime(.16,start+.14);
  volume.gain.exponentialRampToValueAtTime(.0001,start+duration);
  source.connect(filter);
  filter.connect(volume);
  volume.connect(context.destination);
  source.start(start);
  source.stop(start+duration);
}
function scheduleStorm(){
  const delay=7000+Math.random()*8000;
  setTimeout(()=>{
    if(!document.hidden){
      const shell=document.querySelector(".app-shell");
      document.body.classList.add("storm-flash");
      shell.classList.add("storm-flash");
      setTimeout(()=>{
        document.body.classList.remove("storm-flash");
        shell.classList.remove("storm-flash");
      },240);
      if(thunderEnabled)setTimeout(playThunder,700+Math.random()*800);
    }
    scheduleStorm();
  },delay);
}
function riskFrom(rain,flow){
  // Transparent prototype heuristic, not an official warning threshold.
  let score=Math.min(100,Math.round(Math.min(rain/80,1)*70 + (flow==null?0:Math.min(flow/500,1)*30)));
  let level=score>=70?"High":score>=35?"Moderate":"Low";
  return {score,level};
}
function makeChart(canvas,labels,data,label,color,old){
  if(old)old.destroy();
  return new Chart($(canvas),{type:"line",data:{labels,datasets:[{label,data,borderColor:color,backgroundColor:color+"22",fill:true,tension:.35,pointRadius:2,pointHoverRadius:4,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:"#071b2b",titleColor:"#fff",bodyColor:"#c9dce6"}},scales:{x:{ticks:{color:"#7895a7",maxTicksLimit:8,font:{size:9}},grid:{display:false}},y:{beginAtZero:true,ticks:{color:"#7895a7",font:{size:9}},grid:{color:"rgba(180,213,232,.08)"}}}}});
}
async function fetchData(){
  $("refreshBtn").disabled=true; setNotice("Connecting to live Open-Meteo forecast and flood model APIs…");
  try{
    const weatherURL=`https://api.open-meteo.com/v1/forecast?latitude=${current.lat}&longitude=${current.lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=precipitation&forecast_days=2&timezone=auto`;
    const floodURL=`https://flood-api.open-meteo.com/v1/flood?latitude=${current.lat}&longitude=${current.lon}&daily=river_discharge&forecast_days=7&timezone=auto`;
    const [wr,fr]=await Promise.all([fetch(weatherURL),fetch(floodURL)]);
    if(!wr.ok)throw new Error("Weather API returned "+wr.status);
    const w=await wr.json(); let f=null;
    if(fr.ok){try{f=await fr.json()}catch(e){}}
    const c=w.current, hourly=w.hourly;
    const nowIndex=hourly.time.findIndex(t=>new Date(t).getTime()>=new Date(c.time).getTime());
    const start=Math.max(0,nowIndex), labels=hourly.time.slice(start,start+24).map(t=>new Date(t).toLocaleTimeString([],{hour:"2-digit"}));
    const rain=hourly.precipitation.slice(start,start+24).map(v=>Number(v||0));
    const total=rain.reduce((a,b)=>a+b,0);
    const riverValues=f?.daily?.river_discharge?.filter(v=>v!=null).map(Number)||[];
    const flow=riverValues.length?riverValues[0]:null;
    const risk=riskFrom(total,flow);
    $("temperature").textContent=fmt(c.temperature_2m);$("humidity").textContent=fmt(c.relative_humidity_2m);
    $("weatherText").textContent=weatherCodes[c.weather_code]||"Current conditions";
    $("rainTotal").textContent=fmt(total);$("rainStatus").textContent=total>=50?"Heavy rainfall forecast":total>=20?"Elevated rainfall forecast":"Forecast accumulation";
    $("riverFlow").textContent=flow==null?"N/A":fmt(flow);$("riverCurrent").textContent=flow==null?"N/A":fmt(flow);
    $("riverStatus").textContent=flow==null?"River model unavailable at this location":"Modelled discharge estimate";
    $("riverDescription").textContent=flow==null?"No river-discharge model value was returned for this coordinate.":"Daily river-discharge forecast for the selected area.";
    $("riskScore").textContent=risk.score;$("riskTitle").textContent=risk.level+" indicative flood risk";
    $("riskDescription").textContent=`Based on ${fmt(total)} mm forecast rainfall over 24 hours${flow==null?" and available weather indicators":` and modelled river discharge of ${fmt(flow)} m³/s`}.`;
    $("riskBanner").className="alert-banner"+(risk.level==="High"?" danger":risk.level==="Moderate"?" warning":"");
    $("alertList").innerHTML="";
    const entries=[
      [risk.level==="High"?"danger":risk.level==="Moderate"?"warn":"ok",`${risk.level} indicative risk assessment`,risk.score>=70?"Forecast indicators have crossed the prototype's high-risk threshold. Check official local alerts.":risk.score>=35?"Some forecast indicators are elevated. Continue monitoring official updates.":"No elevated indicators detected by this prototype at this time."],
      [total>=20?"warn":"ok","Rainfall forecast",`${fmt(total)} mm expected over the next 24 hours.`],
      [flow==null?"warn":"ok","River model status",flow==null?"No discharge value available for this location.":"River-discharge forecast received from Open-Meteo Flood API."]
    ];
    entries.forEach(([type,title,desc])=>{const el=document.createElement("div");el.className="alert-item";el.innerHTML=`<span class="alert-bullet ${type==="ok"?"":type}"></span><div><strong>${title}</strong><p>${desc}</p></div><span class="alert-time">Just now</span>`;$("alertList").appendChild(el)});
    rainChart=makeChart("rainChart",labels,rain,"Rainfall (mm)","#42cbd0",rainChart);
    if(riverValues.length)riverChart=makeChart("riverChart",f.daily.time,riverValues,"River discharge (m³/s)","#63aef4",riverChart);
    else {if(riverChart){riverChart.destroy();riverChart=null} $("riverDescription").textContent="River discharge data is not available for this location. Weather monitoring is still active.";}
    $("updatedAt").textContent="Updated "+new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
    setNotice("Live forecast loaded successfully. Auto-refreshes every 10 minutes. Model data may be delayed or unavailable in some areas.");
  }catch(err){
    setNotice("Could not load live data: "+err.message+". Check your internet connection and try refresh.");
    $("riskTitle").textContent="Data unavailable";$("riskDescription").textContent="No risk assessment can be calculated until live data is retrieved.";$("riskScore").textContent="—";
    $("alertList").innerHTML='<div class="empty-alert">Live data could not be loaded. Use Refresh to retry.</div>';
  }finally{$("refreshBtn").disabled=false;dismissInitialLoading();}
}
async function searchCity(name){
  if(!name.trim())return;
  setNotice("Searching for "+name+"…");
  try{
    const r=await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`);
    const data=await r.json();if(!data.results?.length)throw new Error("City not found");
    const p=data.results[0];current={name:[p.name,p.admin1,p.country].filter(Boolean).join(", "),lat:p.latitude,lon:p.longitude};
    $("locationName").textContent=current.name;$("coordinates").textContent=`${fmt(current.lat)}° N, ${fmt(current.lon)}° E`;fetchData();
  }catch(e){setNotice(e.message+". Try another city name.");}
}
$("searchForm").addEventListener("submit",e=>{e.preventDefault();searchCity($("cityInput").value)});
$("refreshBtn").addEventListener("click",fetchData);
$("thunderToggle").addEventListener("click",async()=>{
  if(thunderEnabled){
    thunderEnabled=false;
    updateThunderButton();
    return;
  }
  const AudioContextConstructor=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextConstructor){setNotice("This browser does not support thunder audio.");return}
  try{
    thunderAudioContext=thunderAudioContext||new AudioContextConstructor();
    await thunderAudioContext.resume();
    thunderEnabled=true;
    updateThunderButton();
  }catch(error){
    setNotice("Thunder audio could not be enabled: "+error.message);
  }
});
$("locateBtn").addEventListener("click",()=>{
 if(!navigator.geolocation){setNotice("Geolocation is not supported by this browser.");return}
 setNotice("Requesting your location permission…");
 navigator.geolocation.getCurrentPosition(pos=>{current={name:"Your current location",lat:pos.coords.latitude,lon:pos.coords.longitude};$("locationName").textContent=current.name;$("coordinates").textContent=`${fmt(current.lat)}° N, ${fmt(current.lon)}° E`;fetchData()},()=>setNotice("Location access was denied or unavailable. Search for a city instead."));
});
scheduleStorm();
fetchData();setInterval(fetchData,600000);
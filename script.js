"use strict";
/* WeatherMind AI — live weather data.
   "AI" features are experimental rule-based estimates computed from the
   live forecast in the browser. No trained ML model is connected. */

/* ================= Pure helpers (also unit-tested in Node) ================= */
const CONDITIONS = {
  0:["Clear sky","☀️"],1:["Mainly clear","🌤️"],2:["Partly cloudy","⛅"],3:["Overcast","☁️"],
  45:["Fog","🌫️"],48:["Fog","🌫️"],51:["Light drizzle","🌦️"],53:["Drizzle","🌦️"],55:["Dense drizzle","🌦️"],
  56:["Freezing drizzle","🌦️"],57:["Freezing drizzle","🌦️"],61:["Light rain","🌧️"],63:["Rain","🌧️"],
  65:["Heavy rain","🌧️"],66:["Freezing rain","🌧️"],67:["Freezing rain","🌧️"],71:["Light snow","🌨️"],
  73:["Snow","❄️"],75:["Heavy snow","❄️"],77:["Snow grains","🌨️"],80:["Rain showers","🌦️"],
  81:["Rain showers","🌧️"],82:["Violent showers","⛈️"],85:["Snow showers","🌨️"],86:["Snow showers","🌨️"],
  95:["Thunderstorm","⛈️"],96:["Thunderstorm with hail","⛈️"],99:["Thunderstorm with hail","⛈️"]
};
const condition = (code) => CONDITIONS[code] || ["Unknown","🌡️"];
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const round1 = (v) => Math.round(v*10)/10;
function weatherKind(code, isDay){
  if(!isDay && (code===0||code===1)) return "night";
  if([95,96,99,82].includes(code)) return "storm";
  if([51,53,55,56,57,61,63,65,66,67,80,81].includes(code)) return "rain";
  if([71,73,75,77,85,86].includes(code)) return "snow";
  if(code===0||code===1) return "sunny";
  return "cloudy";
}
function windDir(deg){
  if(deg==null||isNaN(deg)) return "—";
  return ["N","NE","E","SE","S","SW","W","NW"][Math.round(((deg%360)+360)%360/45)%8];
}
function aqiCategory(aqi){
  if(aqi==null) return ["Unavailable","—"];
  if(aqi<=50) return ["Good","🟢"]; if(aqi<=100) return ["Moderate","🟡"];
  if(aqi<=150) return ["Unhealthy for sensitive groups","🟠"]; if(aqi<=200) return ["Unhealthy","🔴"];
  if(aqi<=300) return ["Very unhealthy","🟣"]; return ["Hazardous","🟤"];
}
function uvCategory(uv){
  if(uv==null) return "Unavailable";
  if(uv<3) return "Low"; if(uv<6) return "Moderate"; if(uv<8) return "High";
  if(uv<11) return "Very high"; return "Extreme";
}
function rainIntensity(mmPerHour){
  if(mmPerHour<=0) return "None"; if(mmPerHour<0.5) return "Very light";
  if(mmPerHour<2.5) return "Light"; if(mmPerHour<7.6) return "Moderate";
  if(mmPerHour<50) return "Heavy"; return "Violent";
}
/* Experimental rain estimate for 15/30/60/120-min windows from 15-min slots.
   slots: array of precipitation mm per 15 min starting "now". */
function rainWindows(slots){
  const out={};
  [15,30,60,120].forEach(min=>{
    const n=min/15, s=slots.slice(0,n);
    const mm=s.reduce((a,b)=>a+(b||0),0);
    const wet=s.filter(v=>(v||0)>0.02).length;
    let prob = s.length? Math.round(clamp((wet/s.length)*70 + Math.min(mm*35,30),0,98)) : 0;
    if(mm<=0.02) prob=Math.min(prob,8);
    out[min]={prob, mm:round1(mm*10)/10, intensity:rainIntensity(mm/(min/60)),
      confidence: s.length>=n? (min<=60?88:76) : 55};
  });
  return out;
}
/* Smart alerts from forecast slices. d:{hourlyCodes,hourlyRainMm,hourlyGust,
   dailyMax,dailyRainMm,currentTemp} returns [{type,severity,title,detail}] */
function buildAlerts(d){
  const alerts=[];
  const maxRainHour=Math.max(0,...(d.hourlyRainMm||[]));
  const rain24=(d.hourlyRainMm||[]).slice(0,24).reduce((a,b)=>a+(b||0),0);
  if(maxRainHour>=15) alerts.push({type:"heavyRain",severity:"red",title:"Heavy rainfall expected",
    detail:"Up to "+round1(maxRainHour)+" mm in one hour in the next 24 h. Avoid waterlogged roads."});
  else if(maxRainHour>=7.6||rain24>=35) alerts.push({type:"heavyRain",severity:"orange",title:"Heavy rain likely",
    detail:"About "+round1(rain24)+" mm expected in 24 h. Carry an umbrella and plan extra travel time."});
  if((d.hourlyCodes||[]).slice(0,24).some(c=>[95,96,99].includes(c)))
    alerts.push({type:"thunderstorm",severity:"orange",title:"Thunderstorms in forecast",
      detail:"Thunderstorm codes appear in the next 24 h. Stay indoors during lightning."});
  const gust=Math.max(0,...(d.hourlyGust||[]).slice(0,24));
  if(gust>=75) alerts.push({type:"wind",severity:"red",title:"Dangerous strong winds",
    detail:"Gusts up to "+Math.round(gust)+" km/h. Secure loose objects; avoid two-wheelers on open roads."});
  else if(gust>=55) alerts.push({type:"wind",severity:"yellow",title:"Strong winds",
    detail:"Gusts up to "+Math.round(gust)+" km/h in the next 24 h."});
  const tmax=Math.max(...(d.dailyMax||[-99]).slice(0,3));
  if(tmax>=43) alerts.push({type:"heatwave",severity:"red",title:"Severe heatwave",
    detail:"Up to "+round1(tmax)+"°C in the next 3 days. Hydrate, avoid midday sun."});
  else if(tmax>=40) alerts.push({type:"heatwave",severity:"orange",title:"Heatwave conditions",
    detail:"Up to "+round1(tmax)+"°C in the next 3 days. Carry water and use shade."});
  const rain3=(d.dailyRainMm||[]).slice(0,3).reduce((a,b)=>a+(b||0),0);
  if(rain3>=120) alerts.push({type:"flood",severity:"red",title:"Flood risk (estimate)",
    detail:"About "+Math.round(rain3)+" mm rain in 3 days. Low-lying areas may flood — follow official warnings."});
  else if(rain3>=70) alerts.push({type:"flood",severity:"yellow",title:"Waterlogging risk (estimate)",
    detail:"About "+Math.round(rain3)+" mm rain in 3 days."});
  if(d.currentTemp!=null && d.currentTemp<=2) alerts.push({type:"extremeTemp",severity:"yellow",
    title:"Near-freezing temperature",detail:"Currently "+round1(d.currentTemp)+"°C. Dress warmly; watch for icy patches."});
  return alerts;
}
function clothingAdvice(temp, rainProb, windKmh){
  let c = temp>=32?"Light cotton clothes, cap and sunglasses":
          temp>=26?"T-shirt and light clothes":
          temp>=20?"Light shirt; carry a thin layer for evening":
          temp>=14?"Light jacket or sweater":
          temp>=7?"Warm jacket and closed shoes":"Heavy winter clothing, gloves and cap";
  if(rainProb>=40) c+=" + raincoat / waterproof shoes";
  if(windKmh>=35) c+="; windproof layer recommended";
  return c;
}
function umbrellaAdvice(prob, mm){
  if(prob>=60||mm>=2) return ["☂️ Yes — carry an umbrella","Rain is likely; a sturdy umbrella or raincoat is worth it."];
  if(prob>=30||mm>=0.3) return ["🌂 Carry a small umbrella","Rain is possible; a compact umbrella is a safe bet."];
  return ["✅ No umbrella needed","Rain chance is low for now."];
}
const CROPS={
  rice:{name:"Rice (paddy)",water:"high",note:"Standing water is normal; watch drainage before heavy rain."},
  wheat:{name:"Wheat",water:"medium",note:"Avoid waterlogging; irrigate at crown-root and flowering stages."},
  maize:{name:"Maize",water:"medium",note:"Sensitive to waterlogging in early stages; ensure drainage."},
  cotton:{name:"Cotton",water:"medium",note:"Excess rain raises boll-rot risk; keep field drained."},
  vegetables:{name:"Vegetables",water:"high",note:"Frequent light irrigation; humidity raises fungal-disease risk."},
  generic:{name:"Generic crop",water:"medium",note:"Balance irrigation with forecast rain."}
};
function irrigationAdvice(cropKey, rainNext3, soilMoisture){
  const crop=CROPS[cropKey]||CROPS.generic;
  if(rainNext3>=25) return "Skip irrigation — about "+Math.round(rainNext3)+" mm rain expected in 3 days covers "+crop.name+" needs.";
  if(rainNext3>=10) return "Delay irrigation 1–2 days — about "+Math.round(rainNext3)+" mm rain expected; recheck soil after rain.";
  if(soilMoisture!=null && soilMoisture<0.15) return "Irrigate soon — topsoil looks dry (model estimate) and little rain is forecast.";
  return "Normal irrigation schedule for "+crop.name+"; little rain forecast ("+Math.round(rainNext3)+" mm / 3 days).";
}
if(typeof module!=="undefined" && module.exports){
  module.exports={condition,weatherKind,windDir,aqiCategory,uvCategory,rainIntensity,rainWindows,buildAlerts,clothingAdvice,umbrellaAdvice,irrigationAdvice,CROPS};
}

/* ================= App ================= */
if(typeof document!=="undefined"){
const $=(id)=>document.getElementById(id);
const esc=(s)=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store={
  get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
let settings=Object.assign({theme:"auto",tempUnit:"C",windUnit:"kmh",notifications:false},store.get("wm_settings",{}));
let alertPrefs=Object.assign({heavyRain:true,thunderstorm:true,wind:true,heatwave:true,flood:true,extremeTemp:true},store.get("wm_alert_prefs",{}));
let saved=store.get("wm_saved",[]);
let place=null, wx=null, aq=null, rainMin=60, mapLayer="rain", deferredInstall=null, notifiedKeys=new Set();

const fmtTemp=(c)=>c==null||isNaN(c)?"—":(settings.tempUnit==="F"?Math.round(c*9/5+32)+"°F":round1(c)+"°C");
const fmtTemp0=(c)=>c==null||isNaN(c)?"—":(settings.tempUnit==="F"?Math.round(c*9/5+32)+"°":Math.round(c)+"°");
const fmtWind=(k)=>k==null||isNaN(k)?"—":(settings.windUnit==="mph"?Math.round(k*0.621)+" mph":Math.round(k)+" km/h");
const fmtTime=(iso)=>{if(!iso)return"—";const t=iso.split("T")[1]||"";let[h,m]=t.split(":").map(Number);
  const ap=h>=12?"PM":"AM";h=h%12||12;return h+":"+(m<10?"0":"")+m+" "+ap};
const fmtDay=(iso)=>{const d=new Date(iso+"T12:00:00");return d.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"})};
function setStatus(msg,err){const el=$("status");el.textContent=msg;el.className="status"+(err?" error":"")}
async function fetchJson(url,ms=12000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(url,{signal:c.signal});if(!r.ok)throw new Error("Network error ("+r.status+")");return await r.json()}
  catch(e){if(e.name==="AbortError")throw new Error("Request timed out — check connection and retry");throw e}
  finally{clearTimeout(t)}}

async function geocode(city){
  const geo=await fetchJson("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(city)+"&count=10&language=en&format=json");
  if(!geo.results||!geo.results.length)throw new Error('City "'+city+'" not found. Check the spelling.');
  const exact=geo.results.filter(r=>r.name&&r.name.toLowerCase()===city.toLowerCase());
  const pool=exact.length?exact:geo.results;
  const r=pool.slice().sort((a,b)=>(b.population||0)-(a.population||0))[0];
  return {name:r.name,admin:r.admin1||"",country:r.country||"",lat:r.latitude,lon:r.longitude};
}
function forecastUrl(lat,lon){
  return "https://api.open-meteo.com/v1/forecast?latitude="+lat+"&longitude="+lon+
  "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m"+
  "&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,cloud_cover,soil_moisture_0_to_1cm"+
  "&minutely_15=temperature_2m,precipitation,rain,weather_code"+
  "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max"+
  "&past_days=7&forecast_days=14&timezone=auto";
}
async function fetchAll(p){
  const [w,a]=await Promise.allSettled([
    fetchJson(forecastUrl(p.lat,p.lon)),
    fetchJson("https://air-quality-api.open-meteo.com/v1/air-quality?latitude="+p.lat+"&longitude="+p.lon+
      "&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&hourly=us_aqi,pm2_5,pm10,grass_pollen,birch_pollen,ragweed_pollen&timezone=auto")
  ]);
  if(w.status!=="fulfilled")throw w.reason;
  return {wx:w.value, aq:a.status==="fulfilled"?a.value:null};
}
/* Index helpers: hourly/minutely arrays start 7 days in the past. */
function nowHourIdx(){const t=wx.current.time.slice(0,13);let i=wx.hourly.time.findIndex(x=>x.slice(0,13)===t);
  if(i<0)i=wx.hourly.time.findIndex(x=>x>wx.current.time);return Math.max(0,i)}
function todayIdx(){const d=wx.current.time.slice(0,10);const i=wx.daily.time.indexOf(d);return i<0?7:i}
function hourSlice(n){const i=nowHourIdx(),out=[];
  for(let k=0;k<n&&i+k<wx.hourly.time.length;k++){const j=i+k;out.push({time:wx.hourly.time[j],
    temp:wx.hourly.temperature_2m[j],code:wx.hourly.weather_code[j],
    rainProb:wx.hourly.precipitation_probability?wx.hourly.precipitation_probability[j]:null,
    rainMm:wx.hourly.precipitation[j],wind:wx.hourly.wind_speed_10m[j],gust:wx.hourly.wind_gusts_10m[j],
    hum:wx.hourly.relative_humidity_2m[j],uv:wx.hourly.uv_index?wx.hourly.uv_index[j]:null,
    cloud:wx.hourly.cloud_cover[j],vis:wx.hourly.visibility?wx.hourly.visibility[j]:null,
    soil:wx.hourly.soil_moisture_0_to_1cm?wx.hourly.soil_moisture_0_to_1cm[j]:null})}return out}
function rainSlots(){
  if(wx.minutely_15&&wx.minutely_15.time){
    const i=wx.minutely_15.time.findIndex(x=>x>=wx.current.time);
    if(i>=0){const s=wx.minutely_15.precipitation.slice(i,i+16);
      if(s.some(v=>v!=null))return{slots:s,source:"15-minute forecast"}}
  }
  /* Fallback: spread next hours' probability/mm into 15-min slots (labelled). */
  const h=hourSlice(4),slots=[];
  h.forEach(x=>{for(let k=0;k<4;k++)slots.push((x.rainMm||0)/4)});
  return{slots,source:"hourly estimate (15-min data unavailable here)"};
}

/* ---------- Canvas charts ---------- */
function setupCanvas(cv){
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(220,cv.clientWidth||(cv.parentElement&&cv.parentElement.clientWidth)||600);
  if(!cv.dataset.h)cv.dataset.h=cv.getAttribute("height")||180;
  const h=w<480?Math.min(Number(cv.dataset.h),175):Number(cv.dataset.h);
  cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
  cv.style.width="100%";cv.style.height=h+"px";
  const ctx=cv.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);
  return{ctx,w,h};
}
/* Charts redraw at the new size on rotate/resize (debounced). */
let resizeTimer=null,lastW=window.innerWidth;
window.addEventListener("resize",()=>{
  if(Math.abs(window.innerWidth-lastW)<2)return; /* ignore mobile URL-bar height changes */
  lastW=window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{if(wx)renderAll()},220);
});
window.addEventListener("orientationchange",()=>{
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{lastW=window.innerWidth;if(wx)renderAll()},320);
});
function chartColors(){return getComputedStyle(document.documentElement).getPropertyValue("--chart").trim()||"#e2e8f0"}
function lineChart(cv,labels,series){
  if(!cv||!labels.length)return;const{ctx,w,h}=setupCanvas(cv);
  const pad={l:38,r:12,t:14,b:26},iw=w-pad.l-pad.r,ih=h-pad.t-pad.b;
  const all=series.flatMap(s=>s.data).filter(v=>v!=null);
  let min=Math.min(...all),max=Math.max(...all);if(min===max){min-=2;max+=2}
  const X=i=>pad.l+iw*(labels.length===1?0.5:i/(labels.length-1)),Y=v=>pad.t+ih*(1-(v-min)/(max-min));
  ctx.strokeStyle="rgba(148,163,184,.35)";ctx.fillStyle=chartColors();ctx.font="11px system-ui";ctx.lineWidth=1;
  [min,(min+max)/2,max].forEach(v=>{ctx.beginPath();ctx.moveTo(pad.l,Y(v));ctx.lineTo(w-pad.r,Y(v));ctx.stroke();
    ctx.fillText(Math.round(v)+"°",6,Y(v)+4)});
  const step=Math.ceil(labels.length/8);
  labels.forEach((l,i)=>{if(i%step===0)ctx.fillText(l,X(i)-14,h-8)});
  series.forEach(s=>{
    if(s.fill){ctx.beginPath();s.data.forEach((v,i)=>i?ctx.lineTo(X(i),Y(v)):ctx.moveTo(X(i),Y(v)));
      ctx.lineTo(X(s.data.length-1),pad.t+ih);ctx.lineTo(X(0),pad.t+ih);ctx.closePath();
      ctx.fillStyle=s.fill;ctx.fill()}
    ctx.beginPath();ctx.strokeStyle=s.color;ctx.lineWidth=2.5;ctx.lineJoin="round";
    s.data.forEach((v,i)=>{if(v==null)return;i?ctx.lineTo(X(i),Y(v)):ctx.moveTo(X(i),Y(v))});ctx.stroke();
    ctx.fillStyle=s.color;s.data.forEach((v,i)=>{if(v==null||i%step)return;
      ctx.beginPath();ctx.arc(X(i),Y(v),3,0,7);ctx.fill()});
  });
}
function barChart(cv,labels,values,color){
  if(!cv||!labels.length)return;const{ctx,w,h}=setupCanvas(cv);
  const pad={l:38,r:12,t:14,b:26},iw=w-pad.l-pad.r,ih=h-pad.t-pad.b;
  const max=Math.max(1,...values),bw=iw/labels.length;
  ctx.fillStyle=chartColors();ctx.font="11px system-ui";
  ctx.fillText(round1(max)+" mm",4,pad.t+4);
  values.forEach((v,i)=>{const bh=ih*(v/max);
    ctx.fillStyle=color;ctx.beginPath();
    ctx.roundRect(pad.l+i*bw+2,pad.t+ih-bh,Math.max(3,bw-5),bh,4);ctx.fill();
    if(i%Math.ceil(labels.length/8)===0)ctx.fillStyle=chartColors(),ctx.fillText(labels[i],pad.l+i*bw,h-8),ctx.fillStyle=color;
  });
}
function ringSvg(pct){
  const r=80,c=2*Math.PI*r,off=c*(1-clamp(pct,0,100)/100);
  return '<svg width="190" height="190" viewBox="0 0 190 190">'+
   '<circle cx="95" cy="95" r="'+r+'" fill="none" stroke="rgba(148,163,184,.3)" stroke-width="15"/>'+
   '<circle cx="95" cy="95" r="'+r+'" fill="none" stroke="url(#rg)" stroke-width="15" stroke-linecap="round" '+
   'stroke-dasharray="'+c+'" stroke-dashoffset="'+off+'" style="transition:stroke-dashoffset .8s"/>'+
   '<defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00D4FF"/>'+
   '<stop offset="1" stop-color="#8B5CF6"/></linearGradient></defs></svg>'+
   '<div class="ring-center"><b>'+pct+'%</b><span>rain chance</span></div>';
}
const hourCard=(x,now)=>'<div class="hour-card'+(now?" now":"")+'"><div class="h-time">'+fmtTime(x.time)+'</div>'+
  '<div class="h-icon">'+condition(x.code)[1]+'</div><div class="h-temp">'+fmtTemp0(x.temp)+'</div>'+
  '<div class="h-rain">💧 '+(x.rainProb==null?"—":Math.round(x.rainProb)+"%")+'</div>'+
  '<div class="h-wind">'+fmtWind(x.wind)+'</div></div>';

/* ---------- Render: overview / hourly / daily ---------- */
function renderOverview(){
  const c=wx.current,ti=todayIdx(),[label,icon]=condition(c.weather_code);
  document.body.dataset.weather=weatherKind(c.weather_code,c.is_day);
  /* Prominent exact area first: "Dilsukhnagar, Hyderabad", then state/country. */
  const mainPlace=[place.locality||place.name,place.city].filter(Boolean)
    .filter((v,i,a)=>a.findIndex(x=>x.toLowerCase()===v.toLowerCase())===i);
  const subPlace=[place.admin,place.country,wx.timezone].filter(Boolean)
    .filter((v,i,a)=>a.findIndex(x=>x.toLowerCase()===v.toLowerCase())===i);
  const exactLine=isFinite(place.lat)&&isFinite(place.lon)?
    '<div class="coords">🎯 '+place.lat.toFixed(5)+", "+place.lon.toFixed(5)+
    (place.accuracy!=null&&isFinite(place.accuracy)?" · accuracy ±"+Math.max(1,Math.round(place.accuracy))+" m":"")+
    (place.exact?" · GPS exact location":"")+'</div>':"";
  $("hero").innerHTML='<div><div class="place">📍 <strong>'+esc(mainPlace.join(", "))+'</strong></div>'+
    (subPlace.length?'<div class="place-sub">'+esc(subPlace.join(" · "))+'</div>':"")+exactLine+
    '<div class="big-temp">'+fmtTemp(c.temperature_2m)+'</div><div class="cond">'+icon+" "+label+'</div>'+
    '<div class="sub">Feels like '+fmtTemp(c.apparent_temperature)+' · H '+fmtTemp(wx.daily.temperature_2m_max[ti])+
    ' / L '+fmtTemp(wx.daily.temperature_2m_min[ti])+'<br>Updated '+fmtTime(c.time)+' local · Live data</div></div>'+
    '<div class="hero-icon" aria-hidden="true">'+icon+'</div>';
  const h0=hourSlice(1)[0]||{};
  const tiles=[
    ["💧 Humidity",Math.round(c.relative_humidity_2m)+"%","Relative humidity"],
    ["🌬 Wind",fmtWind(c.wind_speed_10m),windDir(c.wind_direction_10m)+" · gusts "+fmtWind(c.wind_gusts_10m)],
    ["🧭 Pressure",Math.round(c.pressure_msl)+" hPa","Mean sea level"],
    ["👁 Visibility",h0.vis!=null?round1(h0.vis/1000)+" km":"—","Current hour"],
    ["☀️ UV index",h0.uv!=null?round1(h0.uv):"—",uvCategory(h0.uv)],
    ["☁️ Cloud cover",Math.round(c.cloud_cover)+"%","Sky covered"],
    ["🌧 Rain chance",wx.daily.precipitation_probability_max[ti]!=null?Math.round(wx.daily.precipitation_probability_max[ti])+"%":"—","Today (max)"],
    ["🌅 Sunrise / Sunset",fmtTime(wx.daily.sunrise[ti]),"Sunset "+fmtTime(wx.daily.sunset[ti])]
  ];
  $("tiles").innerHTML=tiles.map(t=>'<div class="tile"><div class="t-label">'+t[0]+'</div><div class="t-value">'+
    t[1]+'</div><div class="t-note">'+t[2]+'</div></div>').join("");
  const hrs=hourSlice(24);
  $("overview-hourly").innerHTML=hrs.map((x,i)=>hourCard(x,i===0)).join("");
  lineChart($("overview-chart"),hrs.map(x=>fmtTime(x.time)),
    [{data:hrs.map(x=>settings.tempUnit==="F"?x.temp*9/5+32:x.temp),color:"#00D4FF",fill:"rgba(0,212,255,.18)"}]);
  /* AI summary + history */
  const rs=rainSlots(),rw=rainWindows(rs.slots),umb=umbrellaAdvice(rw[60].prob,rw[60].mm);
  const cloudy=hrs.find(x=>x.cloud>=80),rainy=hrs.find(x=>(x.rainProb||0)>=50);
  $("ai-summary").innerHTML=[
    umb[0]+" — "+umb[1],
    "👕 "+clothingAdvice(c.temperature_2m,rw[60].prob,c.wind_speed_10m),
    cloudy?"☁️ Cloudy around "+fmtTime(cloudy.time)+".":"☁️ Mostly clear skies in the next 24 h.",
    rainy?"🌧 Rain likely around "+fmtTime(rainy.time)+" ("+Math.round(rainy.rainProb)+"% chance).":"🌧 No strong rain signal in the next 24 h."
  ].map(s=>'<div class="ai-line">'+esc(s)+'</div>').join("");
  let hist="";
  for(let i=ti-7;i<ti;i++){if(i<0)continue;
    hist+='<div class="row-line"><span>'+fmtDay(wx.daily.time[i])+" "+condition(wx.daily.weather_code[i])[1]+
    '</span><span>'+fmtTemp0(wx.daily.temperature_2m_min[i])+" – "+fmtTemp0(wx.daily.temperature_2m_max[i])+
    ' · 🌧 '+round1(wx.daily.precipitation_sum[i]||0)+' mm</span></div>'}
  $("history").innerHTML=hist||'<p class="muted">No history available.</p>';
}
function renderHourly(){
  const hrs=hourSlice(24);
  $("hourly-cards").innerHTML=hrs.map((x,i)=>hourCard(x,i===0)).join("");
  lineChart($("hourly-chart"),hrs.map(x=>fmtTime(x.time)),[
    {data:hrs.map(x=>settings.tempUnit==="F"?x.temp*9/5+32:x.temp),color:"#f59e0b",fill:"rgba(245,158,11,.16)"}]);
  const today=wx.current.time.slice(0,10),out=[];
  wx.hourly.time.forEach((t,j)=>{if(t.startsWith(today)&&t<=wx.current.time&&Number(t.slice(11,13))>=5)
    out.push({time:t,temp:wx.hourly.temperature_2m[j],code:wx.hourly.weather_code[j],
      rainProb:wx.hourly.precipitation_probability?wx.hourly.precipitation_probability[j]:null,
      wind:wx.hourly.wind_speed_10m[j]})});
  $("today-so-far").innerHTML=out.length?out.map((x,i)=>hourCard(x,i===out.length-1)).join(""):
    '<p class="muted">No earlier hours yet today.</p>';
}
function renderDaily(){
  const ti=todayIdx(),days=[];
  for(let i=ti;i<Math.min(ti+14,wx.daily.time.length);i++)days.push(i);
  const lo=Math.min(...days.map(i=>wx.daily.temperature_2m_min[i])),
        hi=Math.max(...days.map(i=>wx.daily.temperature_2m_max[i])),span=Math.max(1,hi-lo);
  $("daily-list").innerHTML=days.map(i=>{
    const a=wx.daily.temperature_2m_min[i],b=wx.daily.temperature_2m_max[i];
    return '<div class="day-row"><span>'+(i===ti?"Today":fmtDay(wx.daily.time[i]))+'</span><span style="font-size:1.4rem">'+
      condition(wx.daily.weather_code[i])[1]+'</span><span class="temp-bar"><i style="left:'+
      ((a-lo)/span*100)+'%;width:'+Math.max(6,(b-a)/span*100)+'%"></i></span><span>'+
      fmtTemp0(a)+" – "+fmtTemp0(b)+'</span><span class="d-rain">💧 '+
      (wx.daily.precipitation_probability_max[i]!=null?Math.round(wx.daily.precipitation_probability_max[i])+"%":"—")+
      ' · '+round1(wx.daily.precipitation_sum[i]||0)+' mm</span></div>'}).join("");
  lineChart($("daily-chart"),days.map(i=>fmtDay(wx.daily.time[i]).split(" ")[0]),[
    {data:days.map(i=>settings.tempUnit==="F"?wx.daily.temperature_2m_max[i]*9/5+32:wx.daily.temperature_2m_max[i]),color:"#f97316"},
    {data:days.map(i=>settings.tempUnit==="F"?wx.daily.temperature_2m_min[i]*9/5+32:wx.daily.temperature_2m_min[i]),color:"#00D4FF"}]);
}
/* ---------- Render: rain prediction ---------- */
function renderRain(){
  const rs=rainSlots(),rw=rainWindows(rs.slots),r=rw[rainMin];
  $("rain-ring").innerHTML=ringSvg(r.prob);
  const umb=umbrellaAdvice(r.prob,r.mm);
  $("rain-details").innerHTML=
    '<div class="row-line"><span>Window</span><b>Next '+rainMin+' minutes</b></div>'+
    '<div class="row-line"><span>Expected rainfall</span><b>'+r.mm+' mm</b></div>'+
    '<div class="row-line"><span>Intensity</span><b>'+r.intensity+'</b></div>'+
    '<div class="row-line"><span>Confidence (estimate)</span><b>'+r.confidence+'%</b></div>'+
    '<div class="meter"><i style="width:'+r.confidence+'%"></i></div>'+
    '<div class="row-line"><span>Data source</span><b>'+esc(rs.source)+'</b></div>';
  const labels=rs.slots.map((_,i)=>"+"+(i*15)+"m");
  barChart($("rain-chart"),labels,rs.slots.map(v=>round1(v||0)),"#00D4FF");
  $("rain-advice").innerHTML='<div class="ai-line">'+esc(umb[0]+" — "+umb[1])+'</div>'+
    '<p class="muted">Experimental estimate from forecast precipitation, not a trained ML model and not radar nowcasting.</p>';
}

/* ---------- Alerts ---------- */
const ALERT_LABELS={heavyRain:"Heavy rainfall",thunderstorm:"Thunderstorms",wind:"Strong winds",
  heatwave:"Heatwaves",flood:"Flood risk",extremeTemp:"Extreme temperature"};
function currentAlerts(){
  const hrs=hourSlice(24),ti=todayIdx();
  return buildAlerts({hourlyCodes:hrs.map(x=>x.code),hourlyRainMm:hrs.map(x=>x.rainMm),
    hourlyGust:hrs.map(x=>x.gust),dailyMax:wx.daily.temperature_2m_max.slice(ti,ti+3),
    dailyRainMm:wx.daily.precipitation_sum.slice(ti,ti+3),currentTemp:wx.current.temperature_2m})
    .filter(a=>alertPrefs[a.type]!==false);
}
function renderAlerts(){
  const alerts=currentAlerts();
  const badge=$("alert-badge");badge.hidden=!alerts.length;badge.textContent=alerts.length;
  $("alerts-list").innerHTML=alerts.length?alerts.map(a=>
    '<div class="alert '+a.severity+'"><div class="sev">'+a.severity+' · '+esc(place.name)+'</div><b>'+
    esc(a.title)+'</b><br>'+esc(a.detail)+'</div>').join(""):
    '<div class="empty">✅ No active alerts for '+esc(place.name)+' based on current forecast thresholds.</div>';
  $("alert-toggles").innerHTML=Object.keys(ALERT_LABELS).map(k=>
    '<label class="switch"><input type="checkbox" data-alert="'+k+'" '+(alertPrefs[k]!==false?"checked":"")+'> '+
    ALERT_LABELS[k]+'</label>').join("");
  document.querySelectorAll("[data-alert]").forEach(cb=>cb.addEventListener("change",()=>{
    alertPrefs[cb.dataset.alert]=cb.checked;store.set("wm_alert_prefs",alertPrefs);renderAlerts()}));
  /* History (deduped by type+place+day) + optional notifications */
  let hist=store.get("wm_alert_history",[]),changed=false;
  const day=wx.current.time.slice(0,10);
  alerts.forEach(a=>{const key=a.type+"|"+place.name+"|"+day;
    if(!hist.some(h=>h.key===key)){hist.unshift({key,when:new Date().toISOString(),place:place.name,
      severity:a.severity,title:a.title});changed=true}
    if(settings.notifications&&a.severity==="red"&&"Notification"in window&&
       Notification.permission==="granted"&&!notifiedKeys.has(key)){
      notifiedKeys.add(key);try{new Notification("WeatherMind AI alert: "+a.title,{body:a.detail})}catch(e){}}
  });
  hist=hist.slice(0,50);if(changed)store.set("wm_alert_history",hist);
  $("alert-history").innerHTML=hist.length?hist.map(h=>
    '<div class="row-line"><span>'+esc(h.title)+' · '+esc(h.place)+'</span><span class="muted">'+
    new Date(h.when).toLocaleString()+' · '+esc(h.severity)+'</span></div>').join(""):
    '<p class="muted">No alerts recorded yet.</p>';
}
/* ---------- Recommendations ---------- */
function bestOutdoorWindow(hrs){
  let best=null;
  hrs.slice(0,14).forEach(x=>{const score=Math.abs(x.temp-25)*2+(x.rainProb||0)*0.8+Math.max(0,x.wind-25);
    if(!best||score<best.score)best={x,score}});
  return best?best.x:null;
}
function renderRecommend(){
  const c=wx.current,hrs=hourSlice(24),rs=rainSlots(),rw=rainWindows(rs.slots);
  const umb=umbrellaAdvice(rw[120].prob,rw[120].mm),best=bestOutdoorWindow(hrs);
  const uvMax=Math.max(0,...hrs.slice(0,12).map(x=>x.uv||0));
  const outdoor=rw[120].prob>=60||c.wind_speed_10m>=45?"Not ideal — rain/wind expected":
    c.temperature_2m>=38?"Avoid midday; go early morning or evening":"Suitable for outdoor activities";
  const cards=[
    ["👕","What to wear",clothingAdvice(c.temperature_2m,rw[120].prob,c.wind_speed_10m)],
    ["☂️","Umbrella?",umb[0]+" — "+umb[1]],
    ["🏃","Outdoor activities",outdoor+(best?". Best time: around "+fmtTime(best.time)+" ("+fmtTemp(best.temp)+", 💧 "+Math.round(best.rainProb||0)+"%).":"")],
    ["🧴","Sun protection",uvMax>=6?"UV up to "+round1(uvMax)+" ("+uvCategory(uvMax)+") — sunscreen, cap and sunglasses.":
      "UV up to "+round1(uvMax)+" ("+uvCategory(uvMax)+") — normal protection is enough."],
    ["💧","Hydration",c.temperature_2m>=33?"Hot day — drink water every 30–45 minutes outdoors.":
      c.temperature_2m>=28?"Warm — carry a water bottle.":"Normal hydration; keep water handy."],
    ["✦","Daily suggestion",(rainy=>rainy?"Plan indoor backup around "+fmtTime(rainy.time)+".":
      "No strong rain signal today — good day to plan outdoor work.")(hrs.find(x=>(x.rainProb||0)>=60))]
  ];
  $("rec-cards").innerHTML=cards.map(x=>'<article class="rec"><div class="r-icon">'+x[0]+'</div><h3>'+
    x[1]+'</h3><p>'+esc(x[2])+'</p></article>').join("");
}
/* ---------- Farming ---------- */
function renderFarming(){
  const ti=todayIdx(),cropKey=$("crop-select").value,crop=CROPS[cropKey];
  const rain3=wx.daily.precipitation_sum.slice(ti,ti+3).reduce((a,b)=>a+(b||0),0);
  const rain7=wx.daily.precipitation_sum.slice(ti,ti+7).reduce((a,b)=>a+(b||0),0);
  const h0=hourSlice(1)[0]||{},hum=wx.current.relative_humidity_2m;
  const tmax=Math.max(...wx.daily.temperature_2m_max.slice(ti,ti+3));
  const risks=[];
  if(rain3>=60)risks.push("Waterlogging / flood risk from heavy rain");
  if(tmax>=40)risks.push("Heat stress on crop");
  if(hum>=85)risks.push("High humidity — fungal disease risk");
  if(rain7<2&&tmax>=36)risks.push("Drought stress building");
  const cards=[
    ["🌾",crop.name,crop.note+" Water need: "+crop.water+"."],
    ["🌧","Rainfall forecast","Next 3 days: "+round1(rain3)+" mm · Next 7 days: "+round1(rain7)+" mm."],
    ["💦","Irrigation",irrigationAdvice(cropKey,rain3,h0.soil)],
    ["🌱","Soil moisture (model)",h0.soil!=null?round1(h0.soil*100)+"% volumetric (0–1 cm estimate, not a sensor).":"Unavailable."],
    ["🌡","Temp & humidity",fmtTemp(wx.current.temperature_2m)+" · humidity "+Math.round(hum)+"% · 3-day max "+fmtTemp(tmax)+"."],
    ["⚠","Crop-weather risks",risks.length?risks.join("; ")+".":"No major crop-weather risk in the next 3 days."]
  ];
  $("farm-cards").innerHTML=cards.map(x=>'<article class="rec"><div class="r-icon">'+x[0]+'</div><h3>'+
    x[1]+'</h3><p>'+esc(x[2])+'</p></article>').join("");
}
/* ---------- Health ---------- */
function renderHealth(){
  const a=aq&&aq.current?aq.current:null,hrs=hourSlice(12);
  const uvMax=Math.max(0,...hrs.map(x=>x.uv||0));
  const [aqiLabel,aqiIcon]=aqiCategory(a?a.us_aqi:null);
  let pollen=null;
  if(aq&&aq.hourly){const idx=Math.max(0,aq.hourly.time.findIndex(t=>t>=wx.current.time));
    const vals=["grass_pollen","birch_pollen","ragweed_pollen"].map(k=>aq.hourly[k]?aq.hourly[k][idx]:null)
      .filter(v=>v!=null);if(vals.length)pollen=Math.max(...vals)}
  const t=wx.current.temperature_2m;
  const cards=[
    [aqiIcon,"Air quality (US AQI)",'<span class="r-big">'+(a&&a.us_aqi!=null?Math.round(a.us_aqi):"—")+"</span><br>"+aqiLabel],
    ["🌫","PM2.5 / PM10",a?("PM2.5 "+round1(a.pm2_5||0)+" µg/m³ · PM10 "+round1(a.pm10||0)+" µg/m³"):"Air-quality data unavailable right now."],
    ["☀️","UV index","Up to "+round1(uvMax)+" today ("+uvCategory(uvMax)+"). "+
      (uvMax>=6?"Use sunscreen, cap and shade at midday.":"Normal sun protection is enough.")],
    ["🌼","Pollen",pollen!=null?round1(pollen)+" grains/m³ (max of grass/birch/ragweed).":
      "Unavailable here — source pollen data covers Europe only."],
    ["🥵","Heat exposure",fmtTemp(t)+" (feels "+fmtTemp(wx.current.apparent_temperature)+"). "+
      (t>=38?"High heat risk — avoid exertion at midday, hydrate often.":
       t>=33?"Warm — take shade breaks and drink water.":"Comfortable heat level.")],
    ["🏃","Outdoor activity",(a&&a.us_aqi>150)?"Avoid outdoor exercise — air quality is poor; wear a mask if going out.":
      (a&&a.us_aqi>100)?"Sensitive people should reduce long outdoor exertion.":
      "Air quality allows normal outdoor activity."]
  ];
  $("health-cards").innerHTML=cards.map(x=>'<article class="rec"><div class="r-icon">'+x[0]+'</div><h3>'+
    x[1]+'</h3><p>'+x[2]+'</p></article>').join("");
}
/* ---------- Maps ---------- */
function renderMap(){
  const url="https://embed.windy.com/embed2.html?lat="+place.lat+"&lon="+place.lon+
    "&detailLat="+place.lat+"&detailLon="+place.lon+"&zoom=7&level=surface&overlay="+mapLayer+
    "&product=ecmwf&menu=&message=true&marker=true&calendar=now&pressure=true&type=map&location=coordinates"+
    "&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1";
  if($("windy-frame").src!==url)$("windy-frame").src=url;
  $("windy-link").href="https://www.windy.com/?"+mapLayer+","+place.lat+","+place.lon+",7";
}
/* ---------- Saved locations ---------- */
async function renderSaved(){
  $("saved-list").innerHTML=saved.length?saved.map((s,i)=>
    '<div class="saved-item"><b>★ '+esc(s.name)+(s.country?", "+esc(s.country):"")+'</b>'+
    '<button class="btn sm" data-load-saved="'+i+'">View</button>'+
    '<button class="btn sm" data-del-saved="'+i+'">✕ Remove</button></div>').join(""):
    '<div class="empty">No saved locations yet. Search a city, then tap “Save current location”.</div>';
  document.querySelectorAll("[data-load-saved]").forEach(b=>b.onclick=()=>loadPlace(saved[+b.dataset.loadSaved]));
  document.querySelectorAll("[data-del-saved]").forEach(b=>b.onclick=()=>{
    saved.splice(+b.dataset.delSaved,1);store.set("wm_saved",saved);renderSaved()});
  if(!saved.length){$("compare").innerHTML='<p class="muted">Save 2+ locations to compare live weather.</p>';return}
  $("compare").innerHTML='<p class="muted">Loading live comparison…</p>';
  const rows=await Promise.all(saved.map(async s=>{
    try{const d=await fetchJson("https://api.open-meteo.com/v1/forecast?latitude="+s.lat+"&longitude="+s.lon+
      "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto");
      const c=d.current;return"<tr><td>★ "+esc(s.name)+"</td><td>"+condition(c.weather_code)[1]+" "+
        condition(c.weather_code)[0]+"</td><td>"+fmtTemp(c.temperature_2m)+"</td><td>"+
        Math.round(c.relative_humidity_2m)+"%</td><td>"+fmtWind(c.wind_speed_10m)+"</td></tr>"}
    catch(e){return"<tr><td>★ "+esc(s.name)+"</td><td colspan='4'>Unavailable</td></tr>"}}));
  $("compare").innerHTML='<table class="compare"><tr><th>Location</th><th>Condition</th><th>Temp</th><th>Humidity</th><th>Wind</th></tr>'+
    rows.join("")+"</table>";
}

/* ---------- Travel planner ---------- */
function hourAt(data,date,time){
  const key=date+"T"+time.slice(0,2);let i=data.hourly.time.findIndex(t=>t.slice(0,13)===key);
  if(i<0)i=data.hourly.time.findIndex(t=>t>date+"T"+time);
  if(i<0)return null;
  return{time:data.hourly.time[i],temp:data.hourly.temperature_2m[i],code:data.hourly.weather_code[i],
    rainProb:data.hourly.precipitation_probability?data.hourly.precipitation_probability[i]:null,
    wind:data.hourly.wind_speed_10m[i],gust:data.hourly.wind_gusts_10m[i]};
}
const travelScore=x=>x?(x.rainProb||0)*1.2+Math.max(0,x.wind-30)*1.5+Math.max(0,x.temp-36)*6+Math.max(0,8-x.temp)*2:999;
async function planTravel(ev){
  ev.preventDefault();
  const from=$("travel-from").value.trim(),to=$("travel-to").value.trim(),
        date=$("travel-date").value,time=$("travel-time").value||"08:00",
        dur=clamp(Number($("travel-duration").value)||6,1,48);
  const st=$("travel-status");st.textContent="Fetching live route weather…";st.className="status";
  try{
    const [a,b]=await Promise.all([geocode(from),geocode(to)]);
    const mid={name:"Mid-route",lat:(a.lat+b.lat)/2,lon:(a.lon+b.lon)/2};
    const [da,dm,db]=await Promise.all([a,mid,b].map(p=>fetchJson(forecastUrl(p.lat,p.lon))));
    const depHour=Number(time.slice(0,2));
    const at=(data,addH)=>{const d=new Date(date+"T00:00:00");d.setHours(depHour+addH);
      const ds=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
      return hourAt(data,ds,String(d.getHours()).padStart(2,"0")+":00")};
    const points=[[a.name,at(da,0)],["Mid-route",at(dm,Math.round(dur/2))],[b.name,at(db,dur)]];
    if(points.some(p=>!p[1]))throw new Error("Date is outside the 14-day forecast range.");
    /* Alternative departure times: scan -4h..+8h on route-average score */
    const alts=[];
    for(let s=-4;s<=8;s+=2){const xs=[at(da,s),at(dm,s+Math.round(dur/2)),at(db,s+dur)];
      if(xs.every(Boolean))alts.push({shift:s,score:xs.reduce((t,x)=>t+travelScore(x),0)/3,
        label:fmtTime(xs[0].time)})}
    alts.sort((x,y)=>x.score-y.score);
    const risks=[];
    points.forEach(([n,x])=>{if((x.rainProb||0)>=60)risks.push("Heavy rain chance near "+n);
      if(x.gust>=60)risks.push("Strong gusts near "+n);if(x.temp>=40)risks.push("Extreme heat near "+n);
      if([95,96,99].includes(x.code))risks.push("Thunderstorm near "+n)});
    st.textContent="Route weather for "+a.name+" → "+b.name+" on "+fmtDay(date)+".";
    $("travel-result").innerHTML='<div class="route-points">'+points.map(([n,x])=>
      '<article class="rec"><div class="r-icon">'+condition(x.code)[1]+'</div><h3>'+esc(n)+'</h3><p>'+
      fmtTime(x.time)+" · "+condition(x.code)[0]+"<br>"+fmtTemp(x.temp)+" · 💧 "+Math.round(x.rainProb||0)+
      "% rain<br>Wind "+fmtWind(x.wind)+" (gusts "+fmtWind(x.gust)+")</p></article>").join("")+"</div>"+
      '<div class="ai-line">🧳 Recommended departure: <b>'+(alts[0]?alts[0].label:"—")+
      '</b> (lowest rain/heat/wind risk). Alternatives: '+
      alts.slice(1,4).map(x=>x.label).join(", ")+'.</div>'+
      '<div class="ai-line">'+(risks.length?"⚠ Risks: "+esc(risks.join("; "))+".":
      "✅ No major weather risks on this route at the chosen time.")+'</div>'+
      '<p class="muted">Mid-route weather uses the geographic midpoint forecast — an estimate, not road-level data. '+
      '<a href="https://www.windy.com/?rain,'+mid.lat+","+mid.lon+',6" target="_blank" rel="noopener">View route area on weather map ↗</a></p>';
  }catch(e){st.textContent=e.message;st.className="status error"}
}
/* ---------- Load + render all ---------- */
function renderAll(){
  renderOverview();renderRain();renderHourly();renderDaily();renderAlerts();
  renderRecommend();renderFarming();renderHealth();renderMap();
}
async function loadPlace(p){
  place=p;$("loading").hidden=false;setStatus("Loading live weather for "+p.name+"…");
  try{
    const d=await fetchAll(p);wx=d.wx;aq=d.aq;renderAll();renderSaved();
    setStatus("Live weather for "+p.name+" · updated "+fmtTime(wx.current.time)+" ("+(wx.timezone||"local")+")");
  }catch(e){setStatus("Could not load weather: "+e.message,true)}
  finally{$("loading").hidden=true}
}
async function loadCity(city){
  $("loading").hidden=false;
  try{await loadPlace(await geocode(city))}
  catch(e){setStatus(e.message,true);$("loading").hidden=true}
}
/* Exact current location, still fast:
   1) cached place renders instantly (no blank wait),
   2) watchPosition with enableHighAccuracy gives a first fix quickly,
      then keeps refining it (GPS fixes improve over a few seconds),
   3) weather loads on the first fix in parallel with reverse-geocoding,
   4) a better fix updates the exact locality/coords/accuracy on screen,
      and reloads weather only if it actually moved (>300 m). */
function cachedLocation(){try{const c=store.get("wm_last_location",null);
  return c&&isFinite(c.lat)&&isFinite(c.lon)?c:null}catch(e){return null}}
function saveLocation(p){store.set("wm_last_location",
  {name:p.name,city:p.city||"",locality:p.locality||"",admin:p.admin||"",country:p.country||"",
   lat:p.lat,lon:p.lon,accuracy:p.accuracy!=null?p.accuracy:null,exact:!!p.exact,ts:Date.now()})}
function distKm(a,b){const R=6371,dLa=(b.lat-a.lat)*Math.PI/180,dLo=(b.lon-a.lon)*Math.PI/180;
  const h=Math.sin(dLa/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLo/2)**2;
  return 2*R*Math.asin(Math.sqrt(h))}
/* Exact area name inside the city (e.g. "Dilsukhnagar, Hyderabad"), not
   just the city. BigDataCloud localityInfo (administrative + informative)
   is the primary source for neighbourhood/suburb/ward/locality entries;
   Nominatim (zoom 18) runs in parallel as fallback. Results are merged:
   a city-only answer from one source is NEVER final when the other
   source knows the area — that was why only "Hyderabad" showed. */
const AREA_SCORES=[[/neighbou?rhood/i,100],[/suburb/i,96],[/quarter/i,92],
  [/\bward\b/i,90],[/residential/i,88],[/locality/i,86],[/village|hamlet/i,84],
  [/city district|borough/i,80],[/\btown\b/i,78],
  [/mandal|subdistrict|tehsil|taluk/i,76],[/municipality/i,72]];
function cleanPlaceName(v){return String(v==null?"":v).trim().replace(/\s+/g," ")}
function samePlace(a,b){return cleanPlaceName(a).toLowerCase()===
  cleanPlaceName(b).toLowerCase()&&cleanPlaceName(a)!==""}
function pickArea(candidates,exclude){
  const ex=(exclude||[]).map(v=>cleanPlaceName(v).toLowerCase()).filter(Boolean);
  const ok=candidates.filter(c=>c.name&&c.name.length>1&&!/^\d+$/.test(c.name)&&
      !ex.includes(c.name.toLowerCase())&&
      !/municipal corporation|district$/i.test(c.name))
    .sort((a,b)=>b.score-a.score);
  return ok.length?ok[0].name:"";
}
function bigDataCloudPlace(r){
  if(!r||typeof r!=="object")return null;
  const city=cleanPlaceName(r.city),admin=cleanPlaceName(r.principalSubdivision),
    country=cleanPlaceName(r.countryName);
  const info=r.localityInfo||{};
  const entries=[...(info.administrative||[]),...(info.informative||[])];
  const cands=[];
  /* BigDataCloud's own locality field is usually the suburb/area. */
  if(cleanPlaceName(r.locality))cands.push({name:cleanPlaceName(r.locality),score:94});
  entries.forEach(x=>{
    const name=cleanPlaceName(x&&x.name);if(!name)return;
    const desc=String((x&&x.description)||"");
    let score=0;
    for(const[re,s]of AREA_SCORES)if(re.test(desc)){score=s;break}
    const lvl=Number(x&&x.adminLevel);
    /* adminLevel 9-11 = ward/suburb-level divisions inside a city. */
    if(isFinite(lvl)&&lvl>=9)score=Math.max(score,64+lvl*2);
    if(score)cands.push({name,score:score+Math.min(6,Number(x&&x.order)||0)/10});
  });
  return{locality:pickArea(cands,[city,admin,country]),city,admin,country};
}
function nominatimPlace(r){
  const a=(r&&r.address)||{};
  const city=cleanPlaceName(a.city||a.town||a.municipality||a.county||"");
  const fields=[["neighbourhood",100],["suburb",96],["quarter",92],
    ["residential",88],["village",84],["hamlet",84],["city_district",80],
    ["borough",78],["town",76],["municipality",72]];
  const cands=fields.map(([f,s])=>({name:cleanPlaceName(a[f]),score:s}))
    .filter(c=>c.name);
  return{locality:pickArea(cands,[city,a.state,a.country]),city,
    admin:cleanPlaceName(a.state),country:cleanPlaceName(a.country)};
}
let reverseCache=null;
async function reverseName(lat,lon){
  /* GPS refinement calls this repeatedly; reuse a fresh nearby result. */
  if(reverseCache&&distKm(reverseCache,{lat,lon})<0.1&&
     Date.now()-reverseCache.ts<120000)return reverseCache.promise;
  const promise=(async()=>{
    const[bdc,nom]=await Promise.allSettled([
      fetchJson("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude="+lat+
        "&longitude="+lon+"&localityLanguage=en",5000).then(bigDataCloudPlace),
      fetchJson("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat="+
        lat+"&lon="+lon,5000).then(nominatimPlace)
    ]);
    const b=bdc.status==="fulfilled"?bdc.value:null;
    const n=nom.status==="fulfilled"?nom.value:null;
    if(!b&&!n)throw new Error("Could not resolve area name");
    let locality=(b&&b.locality)||(n&&n.locality)||"";
    const cities=[b&&b.city,n&&n.city].filter(Boolean);
    /* Prefer a city that differs from the area ("Dilsukhnagar" + "Hyderabad"). */
    let city=cities.find(c=>!samePlace(c,locality))||cities[0]||"";
    if(samePlace(locality,city))locality="";
    return{name:locality||city||"My Location",locality,city,
      admin:(b&&b.admin)||(n&&n.admin)||"",
      country:(b&&b.country)||(n&&n.country)||""};
  })();
  reverseCache={lat,lon,ts:Date.now(),promise};
  promise.catch(()=>{if(reverseCache&&reverseCache.promise===promise)reverseCache=null});
  return promise;
}
function exactStatus(p){
  return "📍 "+[p.locality||p.name,p.city,p.admin].filter(Boolean)
    .filter((v,i,a)=>a.findIndex(x=>x.toLowerCase()===v.toLowerCase())===i).join(", ")+
    " · "+p.lat.toFixed(5)+", "+p.lon.toFixed(5)+
    (p.accuracy!=null?" · accuracy ±"+Math.max(1,Math.round(p.accuracy))+" m":"");
}
async function loadCoords(lat,lon,accuracy,known){
  /* Only reuse the old name if truly the same spot (<500 m); the exact
     locality is re-resolved below either way. */
  const near=known&&distKm(known,{lat,lon})<0.5;
  const p=near?{...known,lat,lon,accuracy,exact:true}
    :{name:"My Location",city:"",locality:"",admin:"",country:"",lat,lon,accuracy,exact:true};
  const nameP=reverseName(lat,lon).catch(()=>null);
  const weatherP=loadPlace(p); /* weather + name in parallel */
  nameP.then(n=>{if(!n)return;Object.assign(p,n);saveLocation(p);
    if(place===p&&wx){renderOverview();renderSaved();setStatus(exactStatus(p)+" · live weather updated")}});
  await weatherP;saveLocation(p);
  return p;
}
/* watchPosition: call onFix for every improving fix; resolves with the
   best fix once accuracy is good (<=25 m), fixes stop improving, or the
   refine window ends. Rejects only if no fix at all arrives in time. */
function geoWatchBest(onFix,refineMs){
  return new Promise((res,rej)=>{
    if(!navigator.geolocation)return rej(Object.assign(new Error("unsupported"),{code:0}));
    let best=null,settled=false,lastImprove=Date.now();
    const finish=()=>{if(settled)return;settled=true;clearTimeout(hard);clearInterval(tick);
      navigator.geolocation.clearWatch(id);
      if(best)res(best);else rej(Object.assign(new Error("unavailable"),{code:2}))};
    const id=navigator.geolocation.watchPosition(pos=>{
      const fix={lat:pos.coords.latitude,lon:pos.coords.longitude,
        accuracy:pos.coords.accuracy!=null?pos.coords.accuracy:null};
      if(!best||(fix.accuracy!=null&&(best.accuracy==null||fix.accuracy<best.accuracy))){
        best=fix;lastImprove=Date.now();onFix(fix);
        if(fix.accuracy!=null&&fix.accuracy<=25)finish();
      }
    },err=>{if(!best&&(err.code===1)){settled=true;clearTimeout(hard);clearInterval(tick);
        navigator.geolocation.clearWatch(id);rej(err)}
      /* transient errors while refining: keep watching until window ends */},
    {enableHighAccuracy:true,maximumAge:0,timeout:15000});
    const hard=setTimeout(finish,refineMs);
    const tick=setInterval(()=>{ /* good enough and no longer improving */
      if(best&&best.accuracy!=null&&best.accuracy<=60&&Date.now()-lastImprove>3500)finish();
    },500);
  });
}
let locating=false;
async function loadCurrentLocation(fallback,forceFresh){
  if(locating)return;locating=true;
  const btn=$("location-btn"),rbtn=$("refresh-location-btn");
  [btn,rbtn].forEach(b=>{if(b){b.disabled=true;b.classList.add("locating")}});
  const cached=cachedLocation();
  /* Instant: last known place renders now, exact GPS updates it after. */
  let instantP=null;
  if(cached&&(fallback||forceFresh))instantP=loadPlace({...cached});
  let loadedAt=null,loadP=null,currentPlace=null;
  try{
    setStatus("📍 Detecting exact location…");
    if(!cached)$("loading").hidden=false;
    const best=await geoWatchBest(fix=>{
      setStatus("📍 Exact location found · accuracy ±"+
        (fix.accuracy!=null?Math.max(1,Math.round(fix.accuracy))+" m":"—")+" · refining…");
      const moved=!loadedAt||distKm(loadedAt,fix)>0.3;
      if(moved&&!loadP){
        loadedAt=fix;
        loadP=(async()=>{if(instantP)await instantP;
          currentPlace=await loadCoords(fix.lat,fix.lon,fix.accuracy,cached);loadP=null})();
      }else if(currentPlace&&place===currentPlace){
        /* Same area, sharper fix: update exact coords/accuracy/name only,
           no weather refetch needed. */
        currentPlace.lat=fix.lat;currentPlace.lon=fix.lon;currentPlace.accuracy=fix.accuracy;
        if(wx)renderOverview();
        reverseName(fix.lat,fix.lon).then(n=>{if(!n||place!==currentPlace)return;
          Object.assign(currentPlace,n);saveLocation(currentPlace);
          if(wx){renderOverview();setStatus(exactStatus(currentPlace))}}).catch(()=>{});
      }
    },12000);
    if(loadP)await loadP;
    if(!currentPlace){ /* fixes arrived but weather load never started */
      if(instantP)await instantP;
      currentPlace=await loadCoords(best.lat,best.lon,best.accuracy,cached);
    }else if(place===currentPlace){
      currentPlace.lat=best.lat;currentPlace.lon=best.lon;currentPlace.accuracy=best.accuracy;
      saveLocation(currentPlace);
      if(wx){renderOverview();setStatus(exactStatus(currentPlace)+" · live weather updated")}
    }
  }catch(e){
    const msg=e.code===1?"Location permission denied — allow location in browser settings, or search a city above.":
      e.code===0?"Location is not supported on this device — search a city above.":
      "Location unavailable right now — search a city above or tap Refresh.";
    if(instantP){await instantP;setStatus(msg+" Showing last known location.",true)}
    else if(fallback){setStatus(msg,true);await loadCity("Hyderabad")}
    else setStatus(msg,true);
  }finally{locating=false;$("loading").hidden=true;
    [btn,rbtn].forEach(b=>{if(b){b.disabled=false;b.classList.remove("locating")}})}
}
/* ---------- Navigation / theme / settings ---------- */
function showSection(name){
  document.querySelectorAll(".page").forEach(s=>s.classList.toggle("active",s.id==="sec-"+name));
  document.querySelectorAll("#main-nav button").forEach(b=>b.classList.toggle("active",b.dataset.section===name));
  document.body.classList.remove("nav-open");$("scrim").hidden=true;
  try{history.replaceState(null,"","#"+name)}catch(e){}
  if(wx&&(name==="overview"||name==="hourly"||name==="daily"||name==="rain"))renderAll();
  window.scrollTo({top:0,behavior:"smooth"});
}
function applyTheme(){
  const dark=settings.theme==="dark"||(settings.theme==="auto"&&
    window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme=dark?"dark":"light";
  document.querySelector('meta[name="theme-color"]').content=dark?"#07111F":"#07111F";
}
function saveSettings(){store.set("wm_settings",settings);applyTheme();if(wx)renderAll()}
function initSettings(){
  $("set-theme").value=settings.theme;$("set-temp-unit").value=settings.tempUnit;
  $("set-wind-unit").value=settings.windUnit;$("set-notifications").checked=!!settings.notifications;
  $("set-theme").onchange=e=>{settings.theme=e.target.value;saveSettings()};
  $("set-temp-unit").onchange=e=>{settings.tempUnit=e.target.value;saveSettings()};
  $("set-wind-unit").onchange=e=>{settings.windUnit=e.target.value;saveSettings()};
  $("set-notifications").onchange=async e=>{
    settings.notifications=e.target.checked;
    if(settings.notifications&&"Notification"in window&&Notification.permission==="default")
      await Notification.requestPermission();
    saveSettings()};
  $("theme-btn").onclick=()=>{
    settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";
    $("set-theme").value=settings.theme;saveSettings()};
}
/* ---------- Install (PWA) ---------- */
function installHint(){
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  return ios?"iPhone: open this link in Safari → Share → Add to Home Screen.":
    "Chrome menu (⋮) → Install app / Add to Home screen.";
}
async function doInstall(){
  if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;return}
  const h=$("install-hint");h.hidden=false;h.textContent=installHint();
  showSection("settings");
}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e});
/* ---------- Init ---------- */
document.addEventListener("DOMContentLoaded",()=>{
  loadCurrentLocation(true); /* auto-detect immediately; Hyderabad only if denied/unavailable */
  applyTheme();initSettings();
  const quick=["Hyderabad","Varanasi","Bengaluru","Chennai","Delhi","Mumbai"];
  $("quick-cities").innerHTML=quick.map(c=>'<button data-city="'+c+'">'+c+"</button>").join("");
  document.querySelectorAll("[data-city]").forEach(b=>b.onclick=()=>loadCity(b.dataset.city));
  document.querySelectorAll("#main-nav button").forEach(b=>b.onclick=()=>showSection(b.dataset.section));
  $("collapse-btn").onclick=()=>document.body.classList.toggle("collapsed");
  $("menu-btn").onclick=()=>{document.body.classList.add("nav-open");$("scrim").hidden=false};
  $("scrim").onclick=()=>{document.body.classList.remove("nav-open");$("scrim").hidden=true};
  $("search-form").addEventListener("submit",e=>{e.preventDefault();
    const v=$("city-input").value.trim();if(v)loadCity(v)});
  $("location-btn").onclick=()=>loadCurrentLocation(false,true);
  $("refresh-location-btn").onclick=()=>loadCurrentLocation(false,true);
  document.querySelectorAll("#rain-windows button").forEach(b=>b.onclick=()=>{
    rainMin=Number(b.dataset.min);
    document.querySelectorAll("#rain-windows button").forEach(x=>x.classList.toggle("active",x===b));
    if(wx)renderRain()});
  document.querySelectorAll("#map-layers button").forEach(b=>b.onclick=()=>{
    mapLayer=b.dataset.layer;
    document.querySelectorAll("#map-layers button").forEach(x=>x.classList.toggle("active",x===b));
    if(place)renderMap()});
  $("crop-select").onchange=()=>{if(wx)renderFarming()};
  $("travel-form").addEventListener("submit",planTravel);
  $("travel-date").value=new Date().toISOString().slice(0,10);
  $("save-current").onclick=()=>{
    if(!place)return;
    if(!saved.some(s=>Math.abs(s.lat-place.lat)<0.01&&Math.abs(s.lon-place.lon)<0.01)){
      saved.push({name:place.name,country:place.country||"",lat:place.lat,lon:place.lon});
      store.set("wm_saved",saved)}
    renderSaved()};
  $("clear-history").onclick=()=>{store.set("wm_alert_history",[]);if(wx)renderAlerts()};
  $("install-btn").onclick=doInstall;$("install-btn-2").onclick=doInstall;
  const start=(location.hash||"").slice(1);
  if(start&&$("sec-"+start))showSection(start);
  if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
});
}

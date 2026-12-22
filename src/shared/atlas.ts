import type {LocationDraft,LocationKind} from './model.js';
type Site=[name:string,kind:LocationKind,x:number,y:number,description:string];
type Region={name:string;sites:Site[]};
export type AtlasRoute={a:string;b:string;hours:number;fuelCost:number};
// Original, setting-neutral geography shared by Nexus and optional custom continuity.
const regions:Region[]=[
 {name:'Concord Belt',sites:[
  ['Nexara','planet',460,430,'A temperate world of river cities, orbital elevators and busy civic ports.'],
  ['Meridian Prime','planet',535,405,'Broad continental shelves host independent trade districts and ship supply markets.'],
  ['Ilyon','planet',425,355,'A dry world with terraced settlements and ancient subsurface reservoirs.'],
  ['Velmora','planet',342,392,'Wind-carved plateaus conceal mineral veins and scattered observatories.'],
  ['Serevane','moon',486,310,'A tidally heated moon with insulated habitats and geothermal wells.'],
  ['Tessarin Gate','station',545,320,'A transit terminal combining repair docks, customs desks and passenger lounges.'],
  ['Orynth Anchorage','station',365,484,'A ring of modular docks offering neutral berths and supply exchanges.'],
  ['Lattice Spindle','other',492,503,'An abandoned communications array whose service tunnels remain accessible.'],
  ['Vesper Arc','system',335,290,'A compact group of inhabited orbits and small navigation relays.'],
  ['Calyndra','planet',565,495,'A world with dense forests, shallow seas and floating agricultural platforms.']
 ]},
 {name:'Veyra Corridor',sites:[
  ['Veyra Station','station',780,420,'A major junction of freight lanes with communal halls, markets and long-stay berths.'],
  ['Korran','planet',650,280,'A rugged upland world where settlements cluster around deep stone quarries.'],
  ['Veridia','planet',665,455,'A green industrial world with canal networks and carefully managed wetlands.'],
  ['Norevyn','planet',769,249,'Pale deserts, salt flats and mobile research towns define its surface.'],
  ['Tavren Minor','moon',718,342,'A rocky moon dotted with prospecting towers and remote shelters.'],
  ['Kelyth Ring','station',867,310,'A rotating habitation ring with machine shops and botanical galleries.'],
  ['Orvessa','planet',892,441,'A stormy ocean world with deep-water settlements and sheltered ports.'],
  ['Sable Relay','station',812,523,'A relay maintenance depot linking frontier and central navigation routes.'],
  ['Brinvar','moon',906,554,'A heavily cratered moon where survey crews chart volatile deposits.'],
  ['Helion Fold','system',961,365,'A sparse stellar system with navigable transfer windows and remote sensor buoys.']
 ]},
 {name:'Aster Basin',sites:[
  ['Asteris','planet',570,620,'A highland research world with open laboratories and wide volcanic valleys.'],
  ['Cinderreach','planet',775,735,'A harsh volcanic world where heat-resistant settlements tap thermal energy.'],
  ['Edravan','planet',621,735,'Wide grasslands surround isolated workshops and resilient farming towns.'],
  ['Ossoryn','moon',685,620,'A dark moon with dense metal deposits and narrow cavern passages.'],
  ['Kestrel Array','station',488,650,'A scientific platform focused on stellar observation and signal analysis.'],
  ['Lyrathen','planet',535,817,'A mineral-rich world of layered canyons and red-brown riverbeds.'],
  ['Varnyx Foundry','station',852,674,'A commercial fabrication platform serving heavy industry and exploration crews.'],
  ['Thermal Weave','other',730,835,'A chain of abandoned energy collectors beyond the settled mining zones.'],
  ['Cairnveyl','moon',883,803,'A small basalt moon with protected landing flats and industrial galleries.'],
  ['Ostel Passage','system',936,714,'A group of distant stellar lanes marked by old navigation towers.']
 ]},
 {name:'Nimbus Reach',sites:[
  ['Nimbus Reach','planet',250,685,'A cloud-wrapped world with mountaintop towns and floating weather platforms.'],
  ['Cryova','planet',195,790,'A frozen world with subglacial research settlements and heated transit tunnels.'],
  ['Mirehaven','planet',380,795,'A marshy world where elevated towns and waterborne trade connect remote districts.'],
  ['Ysilven','planet',102,682,'A dim, cold world with auroras and extensive ice-covered lakes.'],
  ['Drelune','moon',252,890,'An icy moon with small sheltered stations near deep surface fissures.'],
  ['Frostwake Depot','station',124,865,'An enclosed logistics port that supplies cold-weather expeditions.'],
  ['Elyndor Shelf','other',351,643,'A cluster of drifting ice fragments monitored by survey vessels.'],
  ['Vaelstrand','planet',398,904,'A mild coastline world whose long islands support scattered fishing towns.'],
  ['Norvex Observatory','station',85,787,'A quiet observatory tracking atmospheric and stellar anomalies.'],
  ['Pale Meridian','system',171,593,'A remote stellar system crossed by weather-sensitive transit lanes.']
 ]},
 {name:'Outer Drift',sites:[
  ['Outer Drift','system',145,550,'A loose collection of frontier orbits, salvage corridors and independent waypoints.'],
  ['Thalvyr','planet',72,440,'An isolated mineral world where mobile towns follow seasonal dust patterns.'],
  ['Rhovane','planet',164,346,'A fractured rocky world with narrow canyon settlements and isolated hangars.'],
  ['Marnel Hollow','moon',82,546,'A hollowed mining moon with repaired shelters and dormant excavations.'],
  ['Drift Lantern','station',253,462,'A welcoming repair station known for independent mechanics and spare parts.'],
  ['Irvessa','planet',219,261,'An arid plateau world with scattered farms and deep-water drilling sites.'],
  ['Casker Graveyard','other',68,310,'A debris field containing obsolete industrial vessels and survey markers.'],
  ['Beltryn Anchorage','station',294,551,'A modular refuelling stop serving small frontier crews.'],
  ['Quoril','moon',272,352,'A silicon-rich moon with sparse research domes and long shadows.'],
  ['Farwake Loop','system',48,220,'A thinly travelled system marking the edge of established charted lanes.']
 ]},
 {name:'Auric Expanse',sites:[
  ['Aurevyn','planet',535,145,'A gold-tinted world of open plains, mineral springs and solar farms.'],
  ['Nythora','planet',708,118,'A pale world whose settlements circle dramatic polar ridges.'],
  ['Kelveth','planet',839,151,'A world with vast inland lakes and shore-based manufacturing settlements.'],
  ['Tiravel','moon',607,220,'A small moon housing long-duration orbital science experiments.'],
  ['Sunvault Exchange','station',458,185,'A compact trading hub with warehouses and leased cargo berths.'],
  ['Virellan','planet',351,125,'A luminous forest world with dispersed research and agricultural enclaves.'],
  ['Avenor Relay','station',778,195,'A navigation relay equipped with emergency docks and sheltered crew quarters.'],
  ['Ashglass Belt','other',928,205,'A broad belt of dusty fragments and reflective mineral formations.'],
  ['Oryndel','moon',661,62,'An airless moon with small observatories facing open interstellar space.'],
  ['Candescent Verge','system',910,77,'A distant system with bright stellar radiation and well-marked transfer paths.']
 ]}
];
export const atlasLocations:LocationDraft[]=regions.flatMap(r=>r.sites.map(([name,kind,x,y,description])=>({name,kind,x,y,description,region:r.name,hidden:false,archived:false})));
const original:AtlasRoute[]=[
 {a:'Nexara',b:'Meridian Prime',hours:4,fuelCost:2},{a:'Nexara',b:'Ilyon',hours:5,fuelCost:2},
 {a:'Meridian Prime',b:'Asteris',hours:12,fuelCost:4},{a:'Meridian Prime',b:'Veridia',hours:8,fuelCost:3},
 {a:'Veridia',b:'Veyra Station',hours:10,fuelCost:3},{a:'Veridia',b:'Korran',hours:7,fuelCost:2},
 {a:'Asteris',b:'Cinderreach',hours:9,fuelCost:3},{a:'Asteris',b:'Mirehaven',hours:11,fuelCost:3},
 {a:'Mirehaven',b:'Cryova',hours:9,fuelCost:2},{a:'Cryova',b:'Nimbus Reach',hours:6,fuelCost:2},
 {a:'Nimbus Reach',b:'Outer Drift',hours:8,fuelCost:3},{a:'Ilyon',b:'Outer Drift',hours:18,fuelCost:5},
 {a:'Cinderreach',b:'Veyra Station',hours:16,fuelCost:5}
];
const byName=new Map(atlasLocations.map(l=>[l.name,l]));
const key=(a:string,b:string)=>[a,b].sort().join('\0');
const links=new Map(original.map(r=>[key(r.a,r.b),r]));
function connect(a:string,b:string){
 const k=key(a,b);if(links.has(k)||a===b)return;
 const x=byName.get(a)!,y=byName.get(b)!;
 const hours=Math.max(2,Math.round(Math.hypot(x.x-y.x,x.y-y.y)/24));
 links.set(k,{a,b,hours,fuelCost:Math.max(1,Math.ceil(hours/4))});
}
// Each region has a connected local network and optional alternative paths.
for(const region of regions){
 for(let i=1;i<region.sites.length;i++){
  const site=region.sites[i],nearest=region.sites.slice(0,i).sort((a,b)=>Math.hypot(a[2]-site[2],a[3]-site[3])-Math.hypot(b[2]-site[2],b[3]-site[3]))[0];
  connect(nearest[0],site[0]);
 }
 connect(region.sites[0][0],region.sites[region.sites.length-1][0]);
}
connect('Sunvault Exchange','Ilyon');connect('Avenor Relay','Korran');
connect('Virellan','Irvessa');connect('Sable Relay','Ossoryn');
connect('Kestrel Array','Elyndor Shelf');connect('Beltryn Anchorage','Pale Meridian');
export const atlasRoutes:AtlasRoute[]=[...links.values()];
export function defaultAtlas(start:string){
 const locations=atlasLocations.map(l=>({...l})),routes=atlasRoutes.map(r=>({...r}));
 if(start.trim()&&!locations.some(l=>l.name.toLowerCase()===start.trim().toLowerCase())){
  locations.push({name:start.trim(),kind:'station',region:'Campaign origin',x:500,y:550,description:'The starting location chosen by this campaign.',hidden:false,archived:false});
  routes.push({a:start.trim(),b:'Nexara',hours:6,fuelCost:2});
 }
 return {locations,routes};
}

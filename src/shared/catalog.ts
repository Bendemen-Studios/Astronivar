export type CatalogKind='ship'|'vehicle'|'item';
export type CatalogEntry={id:string;kind:CatalogKind;name:string;category:string;model:string;source:string};
// SWAPI factual identifiers and original starter item templates. No RPG rulebook statistics.
export const catalog:CatalogEntry[]=[
 {
  "id": "ship-2",
  "kind": "ship",
  "name": "CR90 corvette",
  "category": "corvette",
  "model": "CR90 corvette",
  "source": "https://swapi.info/api/starships/2"
 },
 {
  "id": "ship-3",
  "kind": "ship",
  "name": "Star Destroyer",
  "category": "Star Destroyer",
  "model": "Imperial I-class Star Destroyer",
  "source": "https://swapi.info/api/starships/3"
 },
 {
  "id": "ship-5",
  "kind": "ship",
  "name": "Sentinel-class landing craft",
  "category": "landing craft",
  "model": "Sentinel-class landing craft",
  "source": "https://swapi.info/api/starships/5"
 },
 {
  "id": "ship-9",
  "kind": "ship",
  "name": "Death Star",
  "category": "Deep Space Mobile Battlestation",
  "model": "DS-1 Orbital Battle Station",
  "source": "https://swapi.info/api/starships/9"
 },
 {
  "id": "ship-10",
  "kind": "ship",
  "name": "Millennium Falcon",
  "category": "Light freighter",
  "model": "YT-1300 light freighter",
  "source": "https://swapi.info/api/starships/10"
 },
 {
  "id": "ship-11",
  "kind": "ship",
  "name": "Y-wing",
  "category": "assault starfighter",
  "model": "BTL Y-wing",
  "source": "https://swapi.info/api/starships/11"
 },
 {
  "id": "ship-12",
  "kind": "ship",
  "name": "X-wing",
  "category": "Starfighter",
  "model": "T-65 X-wing",
  "source": "https://swapi.info/api/starships/12"
 },
 {
  "id": "ship-13",
  "kind": "ship",
  "name": "TIE Advanced x1",
  "category": "Starfighter",
  "model": "Twin Ion Engine Advanced x1",
  "source": "https://swapi.info/api/starships/13"
 },
 {
  "id": "ship-15",
  "kind": "ship",
  "name": "Executor",
  "category": "Star dreadnought",
  "model": "Executor-class star dreadnought",
  "source": "https://swapi.info/api/starships/15"
 },
 {
  "id": "ship-17",
  "kind": "ship",
  "name": "Rebel transport",
  "category": "Medium transport",
  "model": "GR-75 medium transport",
  "source": "https://swapi.info/api/starships/17"
 },
 {
  "id": "ship-21",
  "kind": "ship",
  "name": "Slave 1",
  "category": "Patrol craft",
  "model": "Firespray-31-class patrol and attack",
  "source": "https://swapi.info/api/starships/21"
 },
 {
  "id": "ship-22",
  "kind": "ship",
  "name": "Imperial shuttle",
  "category": "Armed government transport",
  "model": "Lambda-class T-4a shuttle",
  "source": "https://swapi.info/api/starships/22"
 },
 {
  "id": "ship-23",
  "kind": "ship",
  "name": "EF76 Nebulon-B escort frigate",
  "category": "Escort ship",
  "model": "EF76 Nebulon-B escort frigate",
  "source": "https://swapi.info/api/starships/23"
 },
 {
  "id": "ship-27",
  "kind": "ship",
  "name": "Calamari Cruiser",
  "category": "Star Cruiser",
  "model": "MC80 Liberty type Star Cruiser",
  "source": "https://swapi.info/api/starships/27"
 },
 {
  "id": "ship-28",
  "kind": "ship",
  "name": "A-wing",
  "category": "Starfighter",
  "model": "RZ-1 A-wing Interceptor",
  "source": "https://swapi.info/api/starships/28"
 },
 {
  "id": "ship-29",
  "kind": "ship",
  "name": "B-wing",
  "category": "Assault Starfighter",
  "model": "A/SF-01 B-wing starfighter",
  "source": "https://swapi.info/api/starships/29"
 },
 {
  "id": "ship-31",
  "kind": "ship",
  "name": "Republic Cruiser",
  "category": "Space cruiser",
  "model": "Consular-class cruiser",
  "source": "https://swapi.info/api/starships/31"
 },
 {
  "id": "ship-32",
  "kind": "ship",
  "name": "Droid control ship",
  "category": "Droid control ship",
  "model": "Lucrehulk-class Droid Control Ship",
  "source": "https://swapi.info/api/starships/32"
 },
 {
  "id": "ship-39",
  "kind": "ship",
  "name": "Naboo fighter",
  "category": "Starfighter",
  "model": "N-1 starfighter",
  "source": "https://swapi.info/api/starships/39"
 },
 {
  "id": "ship-40",
  "kind": "ship",
  "name": "Naboo Royal Starship",
  "category": "yacht",
  "model": "J-type 327 Nubian royal starship",
  "source": "https://swapi.info/api/starships/40"
 },
 {
  "id": "ship-41",
  "kind": "ship",
  "name": "Scimitar",
  "category": "Space Transport",
  "model": "Star Courier",
  "source": "https://swapi.info/api/starships/41"
 },
 {
  "id": "ship-43",
  "kind": "ship",
  "name": "J-type diplomatic barge",
  "category": "Diplomatic barge",
  "model": "J-type diplomatic barge",
  "source": "https://swapi.info/api/starships/43"
 },
 {
  "id": "ship-47",
  "kind": "ship",
  "name": "AA-9 Coruscant freighter",
  "category": "freighter",
  "model": "Botajef AA-9 Freighter-Liner",
  "source": "https://swapi.info/api/starships/47"
 },
 {
  "id": "ship-48",
  "kind": "ship",
  "name": "Jedi starfighter",
  "category": "Starfighter",
  "model": "Delta-7 Aethersprite-class interceptor",
  "source": "https://swapi.info/api/starships/48"
 },
 {
  "id": "ship-49",
  "kind": "ship",
  "name": "H-type Nubian yacht",
  "category": "yacht",
  "model": "H-type Nubian yacht",
  "source": "https://swapi.info/api/starships/49"
 },
 {
  "id": "ship-52",
  "kind": "ship",
  "name": "Republic Assault ship",
  "category": "assault ship",
  "model": "Acclamator I-class assault ship",
  "source": "https://swapi.info/api/starships/52"
 },
 {
  "id": "ship-58",
  "kind": "ship",
  "name": "Solar Sailer",
  "category": "yacht",
  "model": "Punworcca 116-class interstellar sloop",
  "source": "https://swapi.info/api/starships/58"
 },
 {
  "id": "ship-59",
  "kind": "ship",
  "name": "Trade Federation cruiser",
  "category": "capital ship",
  "model": "Providence-class carrier/destroyer",
  "source": "https://swapi.info/api/starships/59"
 },
 {
  "id": "ship-61",
  "kind": "ship",
  "name": "Theta-class T-2c shuttle",
  "category": "transport",
  "model": "Theta-class T-2c shuttle",
  "source": "https://swapi.info/api/starships/61"
 },
 {
  "id": "ship-63",
  "kind": "ship",
  "name": "Republic attack cruiser",
  "category": "star destroyer",
  "model": "Senator-class Star Destroyer",
  "source": "https://swapi.info/api/starships/63"
 },
 {
  "id": "ship-64",
  "kind": "ship",
  "name": "Naboo star skiff",
  "category": "yacht",
  "model": "J-type star skiff",
  "source": "https://swapi.info/api/starships/64"
 },
 {
  "id": "ship-65",
  "kind": "ship",
  "name": "Jedi Interceptor",
  "category": "starfighter",
  "model": "Eta-2 Actis-class light interceptor",
  "source": "https://swapi.info/api/starships/65"
 },
 {
  "id": "ship-66",
  "kind": "ship",
  "name": "arc-170",
  "category": "starfighter",
  "model": "Aggressive Reconnaissance-170 starfighte",
  "source": "https://swapi.info/api/starships/66"
 },
 {
  "id": "ship-68",
  "kind": "ship",
  "name": "Banking clan frigte",
  "category": "cruiser",
  "model": "Munificent-class star frigate",
  "source": "https://swapi.info/api/starships/68"
 },
 {
  "id": "ship-74",
  "kind": "ship",
  "name": "Belbullab-22 starfighter",
  "category": "starfighter",
  "model": "Belbullab-22 starfighter",
  "source": "https://swapi.info/api/starships/74"
 },
 {
  "id": "ship-75",
  "kind": "ship",
  "name": "V-wing",
  "category": "starfighter",
  "model": "Alpha-3 Nimbus-class V-wing starfighter",
  "source": "https://swapi.info/api/starships/75"
 },
 {
  "id": "vehicle-4",
  "kind": "vehicle",
  "name": "Sand Crawler",
  "category": "wheeled",
  "model": "Digger Crawler",
  "source": "https://swapi.info/api/vehicles/4"
 },
 {
  "id": "vehicle-6",
  "kind": "vehicle",
  "name": "T-16 skyhopper",
  "category": "repulsorcraft",
  "model": "T-16 skyhopper",
  "source": "https://swapi.info/api/vehicles/6"
 },
 {
  "id": "vehicle-7",
  "kind": "vehicle",
  "name": "X-34 landspeeder",
  "category": "repulsorcraft",
  "model": "X-34 landspeeder",
  "source": "https://swapi.info/api/vehicles/7"
 },
 {
  "id": "vehicle-8",
  "kind": "vehicle",
  "name": "TIE/LN starfighter",
  "category": "starfighter",
  "model": "Twin Ion Engine/Ln Starfighter",
  "source": "https://swapi.info/api/vehicles/8"
 },
 {
  "id": "vehicle-14",
  "kind": "vehicle",
  "name": "Snowspeeder",
  "category": "airspeeder",
  "model": "t-47 airspeeder",
  "source": "https://swapi.info/api/vehicles/14"
 },
 {
  "id": "vehicle-16",
  "kind": "vehicle",
  "name": "TIE bomber",
  "category": "space/planetary bomber",
  "model": "TIE/sa bomber",
  "source": "https://swapi.info/api/vehicles/16"
 },
 {
  "id": "vehicle-18",
  "kind": "vehicle",
  "name": "AT-AT",
  "category": "assault walker",
  "model": "All Terrain Armored Transport",
  "source": "https://swapi.info/api/vehicles/18"
 },
 {
  "id": "vehicle-19",
  "kind": "vehicle",
  "name": "AT-ST",
  "category": "walker",
  "model": "All Terrain Scout Transport",
  "source": "https://swapi.info/api/vehicles/19"
 },
 {
  "id": "vehicle-20",
  "kind": "vehicle",
  "name": "Storm IV Twin-Pod cloud car",
  "category": "repulsorcraft",
  "model": "Storm IV Twin-Pod",
  "source": "https://swapi.info/api/vehicles/20"
 },
 {
  "id": "vehicle-24",
  "kind": "vehicle",
  "name": "Sail barge",
  "category": "sail barge",
  "model": "Modified Luxury Sail Barge",
  "source": "https://swapi.info/api/vehicles/24"
 },
 {
  "id": "vehicle-25",
  "kind": "vehicle",
  "name": "Bantha-II cargo skiff",
  "category": "repulsorcraft cargo skiff",
  "model": "Bantha-II",
  "source": "https://swapi.info/api/vehicles/25"
 },
 {
  "id": "vehicle-26",
  "kind": "vehicle",
  "name": "TIE/IN interceptor",
  "category": "starfighter",
  "model": "Twin Ion Engine Interceptor",
  "source": "https://swapi.info/api/vehicles/26"
 },
 {
  "id": "vehicle-30",
  "kind": "vehicle",
  "name": "Imperial Speeder Bike",
  "category": "speeder",
  "model": "74-Z speeder bike",
  "source": "https://swapi.info/api/vehicles/30"
 },
 {
  "id": "vehicle-33",
  "kind": "vehicle",
  "name": "Vulture Droid",
  "category": "starfighter",
  "model": "Vulture-class droid starfighter",
  "source": "https://swapi.info/api/vehicles/33"
 },
 {
  "id": "vehicle-34",
  "kind": "vehicle",
  "name": "Multi-Troop Transport",
  "category": "repulsorcraft",
  "model": "Multi-Troop Transport",
  "source": "https://swapi.info/api/vehicles/34"
 },
 {
  "id": "vehicle-35",
  "kind": "vehicle",
  "name": "Armored Assault Tank",
  "category": "repulsorcraft",
  "model": "Armoured Assault Tank",
  "source": "https://swapi.info/api/vehicles/35"
 },
 {
  "id": "vehicle-36",
  "kind": "vehicle",
  "name": "Single Trooper Aerial Platform",
  "category": "repulsorcraft",
  "model": "Single Trooper Aerial Platform",
  "source": "https://swapi.info/api/vehicles/36"
 },
 {
  "id": "vehicle-37",
  "kind": "vehicle",
  "name": "C-9979 landing craft",
  "category": "landing craft",
  "model": "C-9979 landing craft",
  "source": "https://swapi.info/api/vehicles/37"
 },
 {
  "id": "vehicle-38",
  "kind": "vehicle",
  "name": "Tribubble bongo",
  "category": "submarine",
  "model": "Tribubble bongo",
  "source": "https://swapi.info/api/vehicles/38"
 },
 {
  "id": "vehicle-42",
  "kind": "vehicle",
  "name": "Sith speeder",
  "category": "speeder",
  "model": "FC-20 speeder bike",
  "source": "https://swapi.info/api/vehicles/42"
 },
 {
  "id": "vehicle-44",
  "kind": "vehicle",
  "name": "Zephyr-G swoop bike",
  "category": "repulsorcraft",
  "model": "Zephyr-G swoop bike",
  "source": "https://swapi.info/api/vehicles/44"
 },
 {
  "id": "vehicle-45",
  "kind": "vehicle",
  "name": "Koro-2 Exodrive airspeeder",
  "category": "airspeeder",
  "model": "Koro-2 Exodrive airspeeder",
  "source": "https://swapi.info/api/vehicles/45"
 },
 {
  "id": "vehicle-46",
  "kind": "vehicle",
  "name": "XJ-6 airspeeder",
  "category": "airspeeder",
  "model": "XJ-6 airspeeder",
  "source": "https://swapi.info/api/vehicles/46"
 },
 {
  "id": "vehicle-50",
  "kind": "vehicle",
  "name": "LAAT/i",
  "category": "gunship",
  "model": "Low Altitude Assault Transport/infrantry",
  "source": "https://swapi.info/api/vehicles/50"
 },
 {
  "id": "vehicle-51",
  "kind": "vehicle",
  "name": "LAAT/c",
  "category": "gunship",
  "model": "Low Altitude Assault Transport/carrier",
  "source": "https://swapi.info/api/vehicles/51"
 },
 {
  "id": "vehicle-53",
  "kind": "vehicle",
  "name": "AT-TE",
  "category": "walker",
  "model": "All Terrain Tactical Enforcer",
  "source": "https://swapi.info/api/vehicles/53"
 },
 {
  "id": "vehicle-54",
  "kind": "vehicle",
  "name": "SPHA",
  "category": "walker",
  "model": "Self-Propelled Heavy Artillery",
  "source": "https://swapi.info/api/vehicles/54"
 },
 {
  "id": "vehicle-55",
  "kind": "vehicle",
  "name": "Flitknot speeder",
  "category": "speeder",
  "model": "Flitknot speeder",
  "source": "https://swapi.info/api/vehicles/55"
 },
 {
  "id": "vehicle-56",
  "kind": "vehicle",
  "name": "Neimoidian shuttle",
  "category": "transport",
  "model": "Sheathipede-class transport shuttle",
  "source": "https://swapi.info/api/vehicles/56"
 },
 {
  "id": "vehicle-57",
  "kind": "vehicle",
  "name": "Geonosian starfighter",
  "category": "starfighter",
  "model": "Nantex-class territorial defense",
  "source": "https://swapi.info/api/vehicles/57"
 },
 {
  "id": "vehicle-60",
  "kind": "vehicle",
  "name": "Tsmeu-6 personal wheel bike",
  "category": "wheeled walker",
  "model": "Tsmeu-6 personal wheel bike",
  "source": "https://swapi.info/api/vehicles/60"
 },
 {
  "id": "vehicle-62",
  "kind": "vehicle",
  "name": "Emergency Firespeeder",
  "category": "fire suppression ship",
  "model": "Fire suppression speeder",
  "source": "https://swapi.info/api/vehicles/62"
 },
 {
  "id": "vehicle-67",
  "kind": "vehicle",
  "name": "Droid tri-fighter",
  "category": "droid starfighter",
  "model": "tri-fighter",
  "source": "https://swapi.info/api/vehicles/67"
 },
 {
  "id": "vehicle-69",
  "kind": "vehicle",
  "name": "Oevvaor jet catamaran",
  "category": "airspeeder",
  "model": "Oevvaor jet catamaran",
  "source": "https://swapi.info/api/vehicles/69"
 },
 {
  "id": "vehicle-70",
  "kind": "vehicle",
  "name": "Raddaugh Gnasp fluttercraft",
  "category": "air speeder",
  "model": "Raddaugh Gnasp fluttercraft",
  "source": "https://swapi.info/api/vehicles/70"
 },
 {
  "id": "vehicle-71",
  "kind": "vehicle",
  "name": "Clone turbo tank",
  "category": "wheeled walker",
  "model": "HAVw A6 Juggernaut",
  "source": "https://swapi.info/api/vehicles/71"
 },
 {
  "id": "vehicle-72",
  "kind": "vehicle",
  "name": "Corporate Alliance tank droid",
  "category": "droid tank",
  "model": "NR-N99 Persuader-class droid enforcer",
  "source": "https://swapi.info/api/vehicles/72"
 },
 {
  "id": "vehicle-73",
  "kind": "vehicle",
  "name": "Droid gunship",
  "category": "airspeeder",
  "model": "HMP droid gunship",
  "source": "https://swapi.info/api/vehicles/73"
 },
 {
  "id": "vehicle-76",
  "kind": "vehicle",
  "name": "AT-RT",
  "category": "walker",
  "model": "All Terrain Recon Transport",
  "source": "https://swapi.info/api/vehicles/76"
 },
 {
  "id": "item-1",
  "kind": "item",
  "name": "Lightsaber",
  "category": "Weapon",
  "model": "",
  "source": "https://www.starwars.com/databank/lightsaber"
 },
 {
  "id": "item-2",
  "kind": "item",
  "name": "Bowcaster",
  "category": "Weapon",
  "model": "",
  "source": "https://www.starwars.com/databank/bowcaster"
 },
 {
  "id": "item-3",
  "kind": "item",
  "name": "Thermal detonator",
  "category": "Weapon",
  "model": "",
  "source": "https://www.starwars.com/databank/thermal-detonator"
 },
 {
  "id": "item-4",
  "kind": "item",
  "name": "Comlink",
  "category": "Communication",
  "model": "",
  "source": "https://www.starwars.com/databank/comlink"
 },
 {
  "id": "item-5",
  "kind": "item",
  "name": "Blaster pistol",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-6",
  "kind": "item",
  "name": "Blaster rifle",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-7",
  "kind": "item",
  "name": "Holdout blaster",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-8",
  "kind": "item",
  "name": "Heavy blaster pistol",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-9",
  "kind": "item",
  "name": "Stun baton",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-10",
  "kind": "item",
  "name": "Vibroblade",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-11",
  "kind": "item",
  "name": "Vibroknife",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-12",
  "kind": "item",
  "name": "Electrostaff",
  "category": "Weapon",
  "model": "",
  "source": ""
 },
 {
  "id": "item-13",
  "kind": "item",
  "name": "Training remote",
  "category": "Training",
  "model": "",
  "source": ""
 },
 {
  "id": "item-14",
  "kind": "item",
  "name": "Kyber crystal",
  "category": "Components",
  "model": "",
  "source": ""
 },
 {
  "id": "item-15",
  "kind": "item",
  "name": "Holocron",
  "category": "Artifacts",
  "model": "",
  "source": ""
 },
 {
  "id": "item-16",
  "kind": "item",
  "name": "Datapad",
  "category": "Technology",
  "model": "",
  "source": ""
 },
 {
  "id": "item-17",
  "kind": "item",
  "name": "Holo-projector",
  "category": "Communication",
  "model": "",
  "source": ""
 },
 {
  "id": "item-18",
  "kind": "item",
  "name": "Holo-recorder",
  "category": "Communication",
  "model": "",
  "source": ""
 },
 {
  "id": "item-19",
  "kind": "item",
  "name": "Macrobinoculars",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-20",
  "kind": "item",
  "name": "Electrobinoculars",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-21",
  "kind": "item",
  "name": "Grappling hook",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-22",
  "kind": "item",
  "name": "Lock bypass tool",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-23",
  "kind": "item",
  "name": "Repair kit",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-24",
  "kind": "item",
  "name": "Tool belt",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-25",
  "kind": "item",
  "name": "Power pack",
  "category": "Components",
  "model": "",
  "source": ""
 },
 {
  "id": "item-26",
  "kind": "item",
  "name": "Energy cell",
  "category": "Components",
  "model": "",
  "source": ""
 },
 {
  "id": "item-27",
  "kind": "item",
  "name": "Spare droid parts",
  "category": "Components",
  "model": "",
  "source": ""
 },
 {
  "id": "item-28",
  "kind": "item",
  "name": "Hyperdrive spare parts",
  "category": "Components",
  "model": "",
  "source": ""
 },
 {
  "id": "item-29",
  "kind": "item",
  "name": "Medpac",
  "category": "Medical",
  "model": "",
  "source": ""
 },
 {
  "id": "item-30",
  "kind": "item",
  "name": "Bacta patch",
  "category": "Medical",
  "model": "",
  "source": ""
 },
 {
  "id": "item-31",
  "kind": "item",
  "name": "Bacta tank",
  "category": "Medical",
  "model": "",
  "source": ""
 },
 {
  "id": "item-32",
  "kind": "item",
  "name": "Breathing mask",
  "category": "Survival",
  "model": "",
  "source": ""
 },
 {
  "id": "item-33",
  "kind": "item",
  "name": "Rebreather",
  "category": "Survival",
  "model": "",
  "source": ""
 },
 {
  "id": "item-34",
  "kind": "item",
  "name": "Emergency rations",
  "category": "Survival",
  "model": "",
  "source": ""
 },
 {
  "id": "item-35",
  "kind": "item",
  "name": "Water purifier",
  "category": "Survival",
  "model": "",
  "source": ""
 },
 {
  "id": "item-36",
  "kind": "item",
  "name": "Survival tent",
  "category": "Survival",
  "model": "",
  "source": ""
 },
 {
  "id": "item-37",
  "kind": "item",
  "name": "Flight suit",
  "category": "Armor",
  "model": "",
  "source": ""
 },
 {
  "id": "item-38",
  "kind": "item",
  "name": "Armored vest",
  "category": "Armor",
  "model": "",
  "source": ""
 },
 {
  "id": "item-39",
  "kind": "item",
  "name": "Stormtrooper armor",
  "category": "Armor",
  "model": "",
  "source": ""
 },
 {
  "id": "item-40",
  "kind": "item",
  "name": "Mandalorian armor",
  "category": "Armor",
  "model": "",
  "source": ""
 },
 {
  "id": "item-41",
  "kind": "item",
  "name": "Jetpack",
  "category": "Equipment",
  "model": "",
  "source": ""
 },
 {
  "id": "item-42",
  "kind": "item",
  "name": "Utility belt",
  "category": "Equipment",
  "model": "",
  "source": ""
 },
 {
  "id": "item-43",
  "kind": "item",
  "name": "Cargo crate",
  "category": "Cargo",
  "model": "",
  "source": ""
 },
 {
  "id": "item-44",
  "kind": "item",
  "name": "Tracking beacon",
  "category": "Technology",
  "model": "",
  "source": ""
 },
 {
  "id": "item-45",
  "kind": "item",
  "name": "Restraining bolt",
  "category": "Technology",
  "model": "",
  "source": ""
 },
 {
  "id": "item-46",
  "kind": "item",
  "name": "Security spike",
  "category": "Technology",
  "model": "",
  "source": ""
 },
 {
  "id": "item-47",
  "kind": "item",
  "name": "Astromech toolkit",
  "category": "Tools",
  "model": "",
  "source": ""
 },
 {
  "id": "item-48",
  "kind": "item",
  "name": "Personal shield generator",
  "category": "Equipment",
  "model": "",
  "source": ""
 },
 {
  "id": "item-49",
  "kind": "item",
  "name": "Beskar ingot",
  "category": "Materials",
  "model": "",
  "source": ""
 },
 {
  "id": "item-50",
  "kind": "item",
  "name": "Spice shipment",
  "category": "Cargo",
  "model": "",
  "source": ""
 }
];

// Additional verified Databank references (names only; categories are app labels).
catalog.push(
 ...([
 ['razor-crest','Razor Crest','ship','Transport',''],
 ['ghost','Ghost','ship','Freighter','VCX-100'],
 ['u-wing','U-wing','ship','Transport',''],
 ['tie-silencer','TIE silencer','ship','Starfighter',''],
 ['first-order-star-destroyer','First Order Star Destroyer','ship','Capital ship','Resurgent-class'],
 ['resistance-transport','Resistance Transport','ship','Transport','U-55'],
 ['first-order-tie-echelon','First Order TIE echelon','ship','Shuttle',''],
 ['poe-dameron-s-x-wing-fighter','Poe Dameron’s X-wing starfighter','ship','Starfighter','T-70'],
 ['naboo-n-1-starfighter','Naboo N-1 Starfighter','ship','Starfighter','N-1'],
 ['darksaber','Darksaber','item','Weapon',''],
 ['beskar-spear','Beskar spear','item','Weapon',''],
 ['beskar','Beskar','item','Materials','']
 ] as const).map(([slug,name,kind,category,model])=>({id:'databank-'+slug,name,kind,category,model,source:'https://www.starwars.com/databank/'+slug}))
);

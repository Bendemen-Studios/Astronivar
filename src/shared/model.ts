import type {UniverseKind} from './universe-builder.js';
import type {Progression} from './progression.js';
export type Role = 'admin'|'gm'|'assistant_gm'|'player'|'spectator';
export type User = {id:string;email:string;name:string;isAdmin:boolean};
export type Campaign = {universeKind?:UniverseKind;playerMode?:boolean;id:string;name:string;description:string;era:string;galaxyDate:string;location:string;chapter:string;treasury:number;role:Role};
export type Member = {id:string;name:string;role:Role};
export type EventRecord = {id:string;message:string;actor:string;privateToGm:boolean;createdAt:string};
export type Dashboard = {campaign:Campaign;members:Member[];events:EventRecord[];characterCount:number;locationCount:number;shipCount:number};
export const canManage=(role:Role)=>['admin','gm','assistant_gm'].includes(role);
export const canManageMembers=(role:Role)=>['admin','gm'].includes(role);
export const moduleRegistry = [
 ['characters','Personages','Characters','available'],['dice','Dobbelstenen','Dice roller','available'],
 ['inventory','Inventaris','Inventory','available'],['banking','Bankieren','Banking','available'],
 ['galaxy','Galaxykaart','Galaxy map','available'],['ships','Ruimteschepen','Ships','available'],
 ['catalog','Catalogus','Catalog','available'],['live','Speeltafel','Play table','available'],
 ['missions','Missies','Missions','available'],['factions','Facties','Factions','available'],
 ['npcs','NPC-beheer','NPC management','available'],['combat','Gevechten & battlemap','Encounters & battlemap','available'],['table','Tafelweergave','Table display','available'],['history','Geschiedenis','History','available'],
 ['economy','Economie','Economy','available'],['trade','Handel','Trade','available'],
 ['businesses','Bedrijven','Businesses','available'],['industry','Galactische industrie','Galactic Industries','available'],['staff','Personeel','Staff','available'],
 ['autonomy','Autonomous Galaxy','Autonomous Galaxy','available'],
 ['legacy','Nalatenschap en families','Legacy & families','available'],['global','Wereldmissies','Global Missions','available'],['multiplayer','Multiplayer','Multiplayer','available'],['community','Meet & Play','Meet & Play','available'],['universe','Universumbouwer','Universe Builder','available'],['world','Galactische wereld','Galactic World','available'],['intelligence','Intelligent universum','Intelligent Universe','available'],['toolkit','GM Toolkit & huisregels','GM Toolkit & House Rules','available'],['backups','Back-up dashboard','Backup dashboard','upcoming'],
 ['property','Stations, kolonies & vastgoed','Stations, Colonies & Property','available'],['fleets','Vloten','Fleets','available'],
 ['politics','Politiek & diplomatie','Politics & Diplomacy','available'],['warfare','Galactische oorlogen','Galactic Warfare','available'],
 ['espionage','Galactische inlichtingen & spionage','Galactic Intelligence & Espionage','available'],['research','Onderzoek','Research','upcoming'],['crafting','Productie','Crafting','upcoming']
] as const;
export type ModuleStatus='available'|'upcoming';
export type AvailableModuleId=Extract<(typeof moduleRegistry)[number],readonly [string,string,string,'available']>[0];

export const VERSION='0.22.0';
export type CharacterStatus='active'|'retired'|'deceased';
export type Rating={name:string;value:number};
export type Sheet={progression?:Progression;health:number;maxHealth:number;strain:number;maxStrain:number;attributes:Rating[];skills:Rating[];notes:string};
export type CharacterDraft={name:string;species:string;career:string;biography:string;sheet:Sheet;ownerId:string|null;status:CharacterStatus;xpTotal:number;xpAvailable:number};
export type Character=CharacterDraft & {id:string;ownerName:string|null;revision:number;updatedAt:string};
export const newSheet=():Sheet=>({health:10,maxHealth:10,strain:0,maxStrain:10,attributes:[],skills:[],notes:''});
export const canPlay=(role:Role)=>role==='player'||canManage(role);
export const canEditCharacter=(role:Role,userId:string,ownerId:string|null,status:CharacterStatus)=>canManage(role)||(role==='player'&&userId===ownerId&&status==='active');
export type DieResult={sides:number;values:number[];sign:1|-1};
export type DiceResult={groups:DieResult[];modifier:number;total:number};
export const NARRATIVE_DICE=['boost','ability','proficiency','setback','difficulty','challenge','force'] as const;
export type NarrativeDie=typeof NARRATIVE_DICE[number];
export const NARRATIVE_SYMBOLS=['success','failure','advantage','threat','triumph','despair','light','dark'] as const;
export type NarrativeSymbol=typeof NARRATIVE_SYMBOLS[number];
export type NarrativePool=Record<NarrativeDie,number>;
export type NarrativeCounts=Record<NarrativeSymbol,number>;
export const emptyNarrativeCounts=():NarrativeCounts=>({success:0,failure:0,advantage:0,threat:0,triumph:0,despair:0,light:0,dark:0});
export const emptyNarrativePool=():NarrativePool=>({boost:0,ability:0,proficiency:0,setback:0,difficulty:0,challenge:0,force:0});
export type NarrativeResult={kind:'narrative';pool:NarrativePool;faces:{die:NarrativeDie;symbols:NarrativeSymbol[]}[];counts:NarrativeCounts;netSuccess:number;netAdvantage:number;check:'success'|'failure'|'force'};
export type NumericResult=DiceResult & {kind:'numeric';difficulty?:number;passed?:boolean};
export type RollSource='digital'|'manual';
export type RollRecord=(NumericResult|NarrativeResult) & {source:RollSource;id:string;actor:string;characterName:string|null;formula:string;note:string;visibility:'public'|'gm';createdAt:string};
export type RollPage={items:RollRecord[];nextBefore:string|null};

export const MAX_CREDITS=999999999999;
export const MAX_ITEMS=1000000;
export type StoreRef=string;
export type AssetStore={id:StoreRef;name:string;status:CharacterStatus|'shared';balance:number;canSpend:boolean;canReceive:boolean};
export type CreditKind='opening'|'deposit'|'expense'|'transfer';
export type CreditTransaction={id:string;kind:CreditKind;fromRef:string|null;toRef:string|null;fromName:string|null;toName:string|null;amount:number;fromBalance:number|null;toBalance:number|null;note:string;actor:string;createdAt:string};
export type BankData={accounts:AssetStore[];transactions:CreditTransaction[];nextBefore:string|null};
export type ItemDraft={name:string;category:string;description:string;quantity:number;equipped:number;unitValue:number};
export type InventoryItem=ItemDraft & {id:string;storeRef:string;revision:number};
export type InventoryEvent={id:string;action:'grant'|'adjust'|'consume'|'equip'|'transfer';itemName:string;quantity:number;fromRef:string|null;toRef:string|null;actor:string;createdAt:string;details:Record<string,unknown>};
export type InventoryData={stores:AssetStore[];items:InventoryItem[];events:InventoryEvent[];nextBefore:string|null};

export type LocationKind='planet'|'moon'|'station'|'system'|'other';
export type LocationDraft={name:string;kind:LocationKind;region:string;x:number;y:number;description:string;hidden:boolean;archived:boolean};
export type GalaxyLocation=LocationDraft & {id:string;revision:number};
export type RouteDraft={name:string;originId:string;destinationId:string;hours:number;fuelCost:number;hidden:boolean;active:boolean};
export type GalaxyRoute=RouteDraft & {id:string;revision:number};
export type GalaxyData={locations:GalaxyLocation[];routes:GalaxyRoute[]};
export type ShipStatus='docked'|'active'|'damaged'|'retired'|'destroyed';
export type ShipStats={hull:number;maxHull:number;shield:number;maxShield:number;fuel:number;maxFuel:number;cargoCapacity:number;crewCapacity:number;hyperdrive:string};
export type CrewAssignment={characterId:string;duty:string};
export type ShipDraft={name:string;shipClass:string;ownerCharacterId:string|null;locationId:string|null;status:ShipStatus;stats:ShipStats;notes:string;upgrades:string[];crew:CrewAssignment[]};
export type Ship=Omit<ShipDraft,'crew'> & {id:string;revision:number;ownerName:string|null;locationName:string|null;locationRestricted:boolean;crew:(CrewAssignment&{name:string})[];canTravel:boolean};
export type ShipEvent={id:string;action:'created'|'updated'|'travel';actor:string;fromName:string|null;toName:string|null;routeName:string|null;hours:number|null;fuelCost:number|null;createdAt:string};
export type ShipData={ships:Ship[];locations:GalaxyLocation[];routes:GalaxyRoute[];characters:{id:string;name:string;status:CharacterStatus}[]};
export const defaultShipStats=():ShipStats=>({hull:10,maxHull:10,shield:0,maxShield:0,fuel:20,maxFuel:20,cargoCapacity:10,crewCapacity:4,hyperdrive:''});

export type LiveMode='online'|'hybrid'|'table';
export type LiveSession={id:string;title:string;mode:LiveMode;startedAt:string;startedBy:string};
export type LivePeer={id:string;name:string;mode:'remote'|'table'};

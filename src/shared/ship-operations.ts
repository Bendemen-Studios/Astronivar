export const stations=['Bridge','Sensors','Engineering','Weapons','Cargo','Crew quarters'] as const;
export type Station=typeof stations[number];
export const stationLinks:Record<Station,Station[]>={
 Bridge:['Sensors','Weapons','Crew quarters'],Sensors:['Bridge','Engineering'],Engineering:['Sensors','Cargo'],Weapons:['Bridge','Cargo'],Cargo:['Engineering','Weapons','Crew quarters'],'Crew quarters':['Bridge','Cargo']
};
export const shipUpgrades=['Targeting array','Reinforced plating','Long-range scanner','Repair drone'] as const;
export type ShipUpgrade=typeof shipUpgrades[number];
export type ShipCheck={die:number;bonus:number;total:number;dc:number;passed:boolean};
export type SpaceAction='fire'|'evade'|'restore'|'retreat';
export type Battle={enemy:string;hull:number;maxHull:number;round:number;used:SpaceAction[];evade:boolean;status:'active'|'victory'|'retreated'|'defeat';log:string[]};
export type SpaceEvent={id:string;title:string;description:string;options:[string,string];reward:number};
export type ShipOperations={positions:Record<string,Station>;parts:number;upgrades:ShipUpgrade[];battle:Battle|null;event:SpaceEvent|null;lastScan:number;lastBattle:number;discoveries:{name:string;at:number}[];log:string[]};
export type ShipOperationsView={state:ShipOperations;revision:number;automatic:boolean;mode:'manual'|'automatic';canManage:boolean;crew:{id:string;name:string;station:Station;mine:boolean}[];publicLocation:boolean;canOperate:boolean};
export type ExpeditionContribution={alias:string;check:ShipCheck;task:string};
export type Expedition={id:string;title:string;location:string;date:string;era:string;continuity:string;started:number;finished:number|null;contributions:Record<string,ExpeditionContribution>;outcome:string|null};
export type ExpeditionView={active:Expedition|null;history:Expedition[];available:boolean;mine:string;canPlay:boolean;canStart:boolean};

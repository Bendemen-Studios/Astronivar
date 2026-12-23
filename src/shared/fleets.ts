import type {ShipStats,ShipStatus,GalaxyRoute} from './model.js';
export const fleetMissionKinds=['patrol','transport','escort','survey'] as const;
export type FleetMissionKind=typeof fleetMissionKinds[number];
export const fleetMissions={
 patrol:{name:'Patrol',dc:12,reward:40},
 transport:{name:'Transport',dc:10,reward:30},
 escort:{name:'Escort',dc:15,reward:60},
 survey:{name:'Survey',dc:14,reward:50}
} as const;
export const FLEET_LIMIT=12,FLEET_SERVICE_COST=25;
export type FleetShip={id:string;name:string;status:ShipStatus;siteId:string|null;site:string|null;stats:ShipStats;crewCount:number;fleetId:string|null;serviceUsed:boolean;missionUsed:boolean};
export type FleetLog={day:string;message:string;check?:{die:number;bonus:number;total:number;dc:number;passed:boolean}};
export type Fleet={id:string;name:string;commanderId:string;commander:string;funding:'treasury'|'commander';revision:number;archived:boolean;ships:FleetShip[];canManage:boolean;locationId:string|null;log:FleetLog[]};
export type FleetView={day:string;fleets:Fleet[];eligibleShips:FleetShip[];commanders:{id:string;name:string}[];routes:GalaxyRoute[];canCreate:boolean;gm:boolean;automaticPaused:boolean};

export type Week={key:string;startsAt:number;endsAt:number};
export type GlobalMission=Week&{title:string;narrative:string;objectives:string[]};
export type GlobalAction={objective:number;characterName:string;action:string;at:number;mine:boolean};
export type Ranking={rank:number;alias:string;points:number;objectives:number;completed:number;mine:boolean};
export type Profile={enabled:boolean;alias:string;continuity:string};
export type DirectoryEntry={id:string;alias:string;continuity:string;era:string;date:string;location:string;timelineMatch:boolean;locationMatch:boolean;suggestion:string};
export type LinkKind='alliance'|'meeting';
export type LinkStatus='pending'|'accepted'|'declined'|'closed';
export type MultiplayerLink={id:string;kind:LinkKind;status:LinkStatus;incoming:boolean;otherAlias:string;title:string;premise:string;continuity:string;era:string;date:string;location:string;scheduledAt:number|null;canPlay:boolean};
export type SharedTurn={id:string;alias:string;characterName:string;action:string;dice:number|null;at:number};
export type Timeline={continuity:string;era:string;date:string;location:string};

export type SharedPosition={characterId:string;characterName:string;alias:string;x:number;y:number;mine:boolean};

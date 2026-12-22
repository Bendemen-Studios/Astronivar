export type UniverseKind='nexus'|'custom';
export type UniverseDraft={name:string;premise:string;technology:string;tone:string};
export type UniverseProfile=UniverseDraft & {kind:UniverseKind;revision:number};
export const emptyUniverse:UniverseDraft={name:'',premise:'',technology:'',tone:''};

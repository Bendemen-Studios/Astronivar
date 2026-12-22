export type DifficultyPreset='easy'|'standard'|'hard';
export type HouseRules={summary:string;easy:number;standard:number;hard:number;naturalOutcomes:boolean;rules:{title:string;text:string}[]};
export type GmPrep={sessionTitle:string;agenda:string;privateNotes:string;checklist:{text:string;done:boolean}[]};
export type ToolkitView={revision:number;rules:HouseRules;prep:GmPrep|null};
export const defaultHouseRules=():HouseRules=>({summary:'',easy:10,standard:15,hard:20,naturalOutcomes:false,rules:[]});
export const defaultGmPrep=():GmPrep=>({sessionTitle:'',agenda:'',privateNotes:'',checklist:[]});

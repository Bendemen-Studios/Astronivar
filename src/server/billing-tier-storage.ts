import type {PaidTier} from '../shared/plans.js';
// Historical database identifiers are retained to avoid altering existing subscriptions.
// Keep this translation at the persistence boundary; never expose storage keys to clients.
const storageKeys={adventure:'adventure',voyager:'hyperspace',navigator:'star_cruiser',constellation:'death_star'} as const satisfies Record<PaidTier,string>;
export function toStoredTier(tier:PaidTier):string{return storageKeys[tier];}
export function fromStoredTier(value:unknown):PaidTier|null{
 for(const tier of Object.keys(storageKeys) as PaidTier[])if(storageKeys[tier]===value)return tier;
 return null;
}
export function requireStoredTier(value:unknown):PaidTier{
 const tier=fromStoredTier(value);if(!tier)throw Error('Invalid stored billing tier');return tier;
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('campaign plans no longer render gift cards; central gifting retained',()=>{
 const plans=readFileSync('src/client/campaign-plans.tsx','utf8'),admin=readFileSync('src/client/admin-dashboard.tsx','utf8');
 assert.doesNotMatch(plans,/PlanGrants|Complimentary plan|Gratis toegewezen tier/);
 assert.match(plans,/data\.grant&&TIERS/);
 assert.match(admin,/<PlanGrants/);
});
test('admin sidebar, navigation and page rendering all guard platform admin',()=>{
 const s=readFileSync('src/client/main.tsx','utf8');
 assert.match(s,/user\.isAdmin&&navItem\(sections\.find/);
 assert.match(s,/p==='accounts'&&!user\?\.isAdmin/);
 assert.match(s,/page==='accounts'&&user\.isAdmin&&<AdminNav/);
 assert.match(s,/if\(!user\?\.isAdmin\)\{setAccounts\(\[\]\)/);
});

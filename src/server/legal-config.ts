import {validGa4,type PublicLegalConfig} from '../shared/legal.js';
export function legalConfig(env=process.env):PublicLegalConfig{
 return {operator:env.LEGAL_OPERATOR||'Bendemen',representative:env.LEGAL_REPRESENTATIVE||'Ben van der Leeden',address:env.LEGAL_ADDRESS??'Forel 2c, 3225 PA Hellevoetsluis, Netherlands',kvk:env.LEGAL_KVK||'82882851',vat:env.LEGAL_VAT||'NL003743768B81',email:env.LEGAL_EMAIL||'info@bendemen.nl',phone:env.LEGAL_PHONE||'',hosting:env.LEGAL_HOSTING_PROVIDER??'Virtyx',ga4:validGa4(env.GA4_MEASUREMENT_ID??'G-WH2JZC224Y')};
}

import {validGa4,type PublicLegalConfig} from '../shared/legal.js';
export function legalConfig(env=process.env):PublicLegalConfig{
 return {operator:env.LEGAL_OPERATOR||'Bendemen',representative:env.LEGAL_REPRESENTATIVE||'Ben van der Leeden',address:env.LEGAL_ADDRESS??'Forel 2c, 3225 PA Hellevoetsluis, Netherlands',kvk:env.LEGAL_KVK||'82882851',vat:env.LEGAL_VAT||'NL003743768B81',email:env.LEGAL_EMAIL||'info@bendemen.nl',phone:env.LEGAL_PHONE||'+31 6 835 945 34',hosting:env.LEGAL_HOSTING_PROVIDER??'Virtyx',hostingCountry:env.LEGAL_HOSTING_COUNTRY??'Germany',retention:env.LEGAL_RETENTION??'1 year (ordinary operational logs and backups; active accounts and legal obligations may require different retention)',ga4:validGa4(env.GA4_MEASUREMENT_ID??'G-WH2JZC224Y')};
}

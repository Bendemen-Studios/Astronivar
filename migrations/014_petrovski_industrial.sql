UPDATE story_entries
 SET data=JSON_SET(data,'$.name','Petrovski Industrial'), revision=revision+1
 WHERE kind='factions'
 AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.name')) IN ('United Space Network (USN)','United Space Network','United Space Net (USN)','United Space Net','USN');
UPDATE story_entries
 SET data=JSON_SET(data,'$.description','Salvagers, itinerant shipyards and smugglers operating outside Petrovski Industrial contracts. Their loyalty follows agreements rather than ideology.'), revision=revision+1
 WHERE kind='factions'
 AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.name'))='The Drift Consortium'
 AND BINARY JSON_UNQUOTE(JSON_EXTRACT(data,'$.description'))='Salvagers, itinerant shipyards and smugglers operating outside USN contracts. Their loyalty follows agreements rather than ideology.';

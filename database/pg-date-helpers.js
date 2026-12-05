// Fragments de dates PostgreSQL 18. Chaque fragment attend un paramètre entier de jours signé.
exports.dateOffset = "to_char((now() at time zone 'utc')::date + ?::int,'YYYY-MM-DD')";
exports.tsOffset = "to_char((now() at time zone 'utc') + ?::int * interval '1 day','YYYY-MM-DD HH24:MI:SS')";
exports.today = "to_char((now() at time zone 'utc')::date,'YYYY-MM-DD')";
exports.thisMonth = "to_char(now() at time zone 'utc','YYYY-MM')";

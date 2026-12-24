-- 데이터베이스를 처음 만들 때 한 번 실행된다. 설치할 때 만든 비밀번호를 내부 계정에 넣는다.
\set pgpass `echo "$POSTGRES_PASSWORD"`
\set jwt_exp `echo "$JWT_EXP"`
alter user authenticator with password :'pgpass';
alter user supabase_auth_admin with password :'pgpass';
alter user supabase_storage_admin with password :'pgpass';
alter database postgres set "app.settings.jwt_exp" to :'jwt_exp';

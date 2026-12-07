update users
set two_factor_enabled = :enabled
where id = :id

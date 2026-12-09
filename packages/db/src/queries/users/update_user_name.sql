update users
set name = coalesce(:name::nullable(text), name)
where id = :id

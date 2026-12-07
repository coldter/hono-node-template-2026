select name, slug, description
from roles
where deleted_at is null
order by name asc, id asc

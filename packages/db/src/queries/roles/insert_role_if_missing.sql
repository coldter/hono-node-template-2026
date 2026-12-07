insert into roles (id, name, slug, description)
values (:id, :name, :slug, :description)
on conflict (slug) where deleted_at is null do nothing
returning id, slug

update push_tokens
set is_active = false
where id = :id
  and user_id = :user_id
returning id

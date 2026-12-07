delete from push_tokens
where token = :token
returning id

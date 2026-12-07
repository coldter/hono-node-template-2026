insert into accounts (
  id,
  account_id,
  provider_id,
  user_id,
  password
)
values (
  :id,
  :account_id,
  'credential',
  :user_id,
  :password
)

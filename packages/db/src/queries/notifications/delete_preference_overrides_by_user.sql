delete from notification_preferences
where user_id = :user_id
  and type_pattern <> '*'

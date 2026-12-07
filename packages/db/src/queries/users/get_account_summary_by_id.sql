select
  id,
  name,
  email,
  email_verified as "emailVerified",
  image,
  onboarding_completed_at as "onboardingCompletedAt",
  created_at as "createdAt",
  updated_at as "updatedAt"
from users
where id = :id

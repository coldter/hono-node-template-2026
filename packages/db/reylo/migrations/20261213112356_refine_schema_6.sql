alter table two_factors
  modify column failed_verification_count int not null default '0',
  modify column verified tinyint(1) not null default '1';

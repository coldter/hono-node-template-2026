alter table verifications
  modify column identifier varchar(255) collate utf8mb4_0900_as_cs not null,
  modify column value text collate utf8mb4_0900_as_cs not null;

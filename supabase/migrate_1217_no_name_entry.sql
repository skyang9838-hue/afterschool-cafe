-- 12/17: 입장 때 실명 빼기 → 처음 하트·올리기 때만. 이 파일 다음에 schema.sql 전체를 다시 돌린다 (create or replace).
alter table players alter column real_name drop not null;
alter table players alter column pin_hash drop not null;

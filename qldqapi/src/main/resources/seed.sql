-- Dữ liệu demo bám đúng 3 biểu mẫu hành chính tuần 23/11/2026 - 29/11/2026.
-- CẢNH BÁO: script xóa toàn bộ dữ liệu nghiệp vụ và phiên đăng nhập cũ trước khi nạp lại.
BEGIN;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';

DO $$ BEGIN
 IF to_regclass('public.spring_session_attributes') IS NOT NULL THEN EXECUTE 'TRUNCATE TABLE public.spring_session_attributes'; END IF;
 IF to_regclass('public.spring_session') IS NOT NULL THEN EXECUTE 'TRUNCATE TABLE public.spring_session'; END IF;
END $$;

-- Cơ cấu biên chế dùng chung cho quản lý quân số và phân công trực gác.
CREATE TABLE IF NOT EXISTS squads (
 id BIGSERIAL PRIMARY KEY, code VARCHAR(20) NOT NULL, name VARCHAR(100) NOT NULL,
 display_order INTEGER NOT NULL, CONSTRAINT uk_squads_code UNIQUE(code), CONSTRAINT uk_squads_name UNIQUE(name)
);
CREATE TABLE IF NOT EXISTS duty_tags (
 id BIGSERIAL PRIMARY KEY, name VARCHAR(80) NOT NULL, guard_eligible BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT uk_duty_tags_name UNIQUE(name)
);
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS squad_id BIGINT;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_app_users_squad') THEN
  ALTER TABLE app_users ADD CONSTRAINT fk_app_users_squad FOREIGN KEY (squad_id) REFERENCES squads(id);
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS app_user_duty_tags (
 user_id BIGINT NOT NULL REFERENCES app_users(id), duty_tag_id BIGINT NOT NULL REFERENCES duty_tags(id),
 CONSTRAINT uk_user_duty_tag UNIQUE(user_id,duty_tag_id)
);

TRUNCATE TABLE app_user_duty_tags, push_subscriptions, notifications, activity_logs, leave_requests,
 guard_week_sign_offs, guard_assignments, work_item_assignments,
 guard_shifts, work_items, work_schedules, app_users, duty_tags, squads RESTART IDENTITY CASCADE;

DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='uk_guard_shifts_start_at' AND conrelid='public.guard_shifts'::regclass) THEN
  ALTER TABLE public.guard_shifts ADD CONSTRAINT uk_guard_shifts_start_at UNIQUE (start_at);
 END IF;
END $$;

-- Đồng bộ CHECK constraint enum. PostgreSQL giữ constraint cũ khi Java enum có
-- thêm giá trị, khiến tạo đơn tranh thủ thất bại ở bước ghi notification/activity log.
DO $$
DECLARE
 target RECORD;
 old_constraint RECORD;
BEGIN
 FOR target IN
  SELECT * FROM (VALUES
   ('notifications','type'),
   ('notifications','reference_type'),
   ('activity_logs','action'),
   ('activity_logs','target_type'),
   ('leave_requests','status')
  ) AS enum_column(table_name,column_name)
 LOOP
  FOR old_constraint IN
   SELECT DISTINCT constraint_info.conname
   FROM pg_constraint constraint_info
   JOIN pg_class table_info ON table_info.oid=constraint_info.conrelid
   JOIN pg_namespace schema_info ON schema_info.oid=table_info.relnamespace
   JOIN unnest(constraint_info.conkey) AS constrained_column(attnum) ON TRUE
   JOIN pg_attribute attribute_info
     ON attribute_info.attrelid=table_info.oid
    AND attribute_info.attnum=constrained_column.attnum
   WHERE constraint_info.contype='c'
     AND schema_info.nspname='public'
     AND table_info.relname=target.table_name
     AND attribute_info.attname=target.column_name
  LOOP
   EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',target.table_name,old_constraint.conname);
  END LOOP;
 END LOOP;
END $$;

ALTER TABLE notifications ADD CONSTRAINT ck_notifications_type_values CHECK (type IN
 ('GUARD_ASSIGNED','GUARD_UPDATED','GUARD_CANCELLED','WORK_ASSIGNED','WORK_UPDATED','REMINDER',
  'ACKNOWLEDGEMENT','RESULT_SUBMITTED','INCIDENT_REPORTED','LEAVE_REQUEST_SUBMITTED','LEAVE_REQUEST_DECIDED'));
ALTER TABLE notifications ADD CONSTRAINT ck_notifications_reference_type_values CHECK (reference_type IN
 ('GUARD_SHIFT','WORK_ITEM','AREA_MONITORING_ITEM','WORK_SCHEDULE','LEAVE_REQUEST'));
ALTER TABLE activity_logs ADD CONSTRAINT ck_activity_logs_action_values CHECK (action IN
 ('GUARD_CREATED','GUARD_SCHEDULE_CHANGED','GUARD_ASSIGNMENTS_CHANGED','GUARD_CANCELLED',
  'WORK_SCHEDULE_CREATED','WORK_SCHEDULE_UPDATED','WORK_SCHEDULE_PUBLISHED','WORK_ITEM_CREATED',
  'WORK_ITEM_UPDATED','WORK_ITEM_REMOVED','GUARD_ACKNOWLEDGED','GUARD_RESULT_SUBMITTED',
  'GUARD_INCIDENT_REPORTED','GUARD_WEEK_SIGNED','LEAVE_REQUEST_SUBMITTED','LEAVE_REQUEST_APPROVED',
  'LEAVE_REQUEST_REJECTED'));
ALTER TABLE activity_logs ADD CONSTRAINT ck_activity_logs_target_type_values CHECK (target_type IN
 ('GUARD_SHIFT','GUARD_WEEK','WORK_SCHEDULE','WORK_ITEM','LEAVE_REQUEST'));
ALTER TABLE leave_requests ADD CONSTRAINT ck_leave_requests_status_values CHECK (status IN
 ('PENDING','APPROVED','REJECTED'));

-- Tài khoản xuất hiện trong ba biểu mẫu. Tất cả dùng mật khẩu Demo@123.
INSERT INTO squads (id,code,name,display_order) VALUES
 (1,'A1','Tiểu đội 1',1),(2,'A2','Tiểu đội 2',2),(3,'A3','Tiểu đội 3',3);
INSERT INTO duty_tags (id,name,guard_eligible,created_at,updated_at) VALUES
 (1,'Tiểu đội trưởng',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2,'Làm việc cho cán bộ',FALSE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3,'Bếp',FALSE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (4,'Dân quân bình thường',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (5,'Nhiệm vụ khác',FALSE,'2026-11-20 08:00+07','2026-11-20 08:00+07');
INSERT INTO app_users (username,password_hash,full_name,role,rank_or_position,active,created_at,updated_at) VALUES
 ('chihuy',crypt('Demo@123',gen_salt('bf',10)),'Huỳnh Hiếu Hân','COMMANDER','Trung đội trưởng',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi01',crypt('Demo@123',gen_salt('bf',10)),'Lê Hữu Đạt','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi02',crypt('Demo@123',gen_salt('bf',10)),'Võ Ngọc Sơn','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi03',crypt('Demo@123',gen_salt('bf',10)),'Võ Thành Tâm','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi04',crypt('Demo@123',gen_salt('bf',10)),'Phạm Hoàng Châu','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi05',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Hải Đăng','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi06',crypt('Demo@123',gen_salt('bf',10)),'Trần Đình Hoàng Nhật','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi07',crypt('Demo@123',gen_salt('bf',10)),'Trần Ngọc Sang','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi08',crypt('Demo@123',gen_salt('bf',10)),'Phan Văn Phước','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi09',crypt('Demo@123',gen_salt('bf',10)),'Trịnh Ngọc Duy','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi10',crypt('Demo@123',gen_salt('bf',10)),'Thái Minh Trọng','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi11',crypt('Demo@123',gen_salt('bf',10)),'Dương Đại Phát','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi12',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Quốc Anh','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi13',crypt('Demo@123',gen_salt('bf',10)),'Thái Tấn Toàn','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi14',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Đức Huy','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi15',crypt('Demo@123',gen_salt('bf',10)),'Dương Thế Hoàng','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi16',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Gia Hưng','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi17',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Thông Thiên','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi18',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Ngọc Duy','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi19',crypt('Demo@123',gen_salt('bf',10)),'Bùi Khánh Dũng','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi20',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Minh Hiếu','SOLDIER','Tiểu đội trưởng',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi21',crypt('Demo@123',gen_salt('bf',10)),'Lê Khang','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi22',crypt('Demo@123',gen_salt('bf',10)),'Phan Minh Nhân','SOLDIER','Tiểu đội trưởng',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi23',crypt('Demo@123',gen_salt('bf',10)),'Đặng Tiến Vũ','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi24',crypt('Demo@123',gen_salt('bf',10)),'Lê Anh Tuấn','SOLDIER','Tiểu đội trưởng',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi25',crypt('Demo@123',gen_salt('bf',10)),'Lê Hồng Duy','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 ('chiensi26',crypt('Demo@123',gen_salt('bf',10)),'Nguyễn Đức Tâm','SOLDIER','Chiến sĩ DQTT',TRUE,'2026-11-20 08:00+07','2026-11-20 08:00+07');

UPDATE app_users SET squad_id=1 WHERE username IN ('chiensi20','chiensi01','chiensi05','chiensi18','chiensi12','chiensi10','chiensi16','chiensi02','chiensi21');
UPDATE app_users SET squad_id=2 WHERE username IN ('chiensi22','chiensi17','chiensi09','chiensi07','chiensi14','chiensi15','chiensi11','chiensi03','chiensi23');
UPDATE app_users SET squad_id=3 WHERE username IN ('chiensi24','chiensi08','chiensi19','chiensi04','chiensi25','chiensi06','chiensi26','chiensi13');
INSERT INTO app_user_duty_tags (user_id,duty_tag_id)
SELECT id,4 FROM app_users WHERE role='SOLDIER';
INSERT INTO app_user_duty_tags (user_id,duty_tag_id)
SELECT id,1 FROM app_users WHERE username IN ('chiensi20','chiensi22','chiensi24');

-- 84 ca của lịch gác; ca 01:00, 03:00, 05:00 nằm ở ngày dương lịch kế tiếp.
WITH slot_data(slot_no,start_time) AS (VALUES
 (1,TIME '07:00'),(2,TIME '09:00'),(3,TIME '11:00'),(4,TIME '13:00'),(5,TIME '15:00'),(6,TIME '17:00'),
 (7,TIME '19:00'),(8,TIME '21:00'),(9,TIME '23:00'),(10,TIME '01:00'),(11,TIME '03:00'),(12,TIME '05:00')
), day_data(day_offset) AS (VALUES (0),(1),(2),(3),(4),(5),(6))
INSERT INTO guard_shifts (id,start_at,end_at,location,note,status,created_by_id,created_at,updated_at)
SELECT 100000+d.day_offset*12+s.slot_no,
 ((DATE '2026-11-23'+d.day_offset+CASE WHEN s.start_time<TIME '07:00' THEN 1 ELSE 0 END)+s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
 (((DATE '2026-11-23'+d.day_offset+CASE WHEN s.start_time<TIME '07:00' THEN 1 ELSE 0 END)+s.start_time)+INTERVAL '2 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh',
 'Cổng chính',NULL,'PUBLISHED',(SELECT id FROM app_users WHERE username='chihuy'),'2026-11-20 08:00+07','2026-11-20 08:00+07'
FROM day_data d CROSS JOIN slot_data s;

-- Mười cặp và thứ tự từng ô được chép đúng từ LỊCH GÁC 23.11 - 29.11.
WITH guard_groups(group_no,first_user,second_user) AS (VALUES
 (1,'chiensi05','chiensi15'),(2,'chiensi03','chiensi16'),(3,'chiensi13','chiensi02'),(4,'chiensi14','chiensi04'),
 (5,'chiensi08','chiensi17'),(6,'chiensi18','chiensi10'),(7,'chiensi07','chiensi09'),(8,'chiensi01','chiensi11'),
 (9,'chiensi12','chiensi19'),(10,'chiensi06','chiensi05')
), day_groups(day_offset,groups) AS (VALUES
 (0,ARRAY[8,9,1,2,3,4,5,6,7,8,9,10]),(1,ARRAY[1,2,3,4,5,6,7,8,9,1,2,3]),
 (2,ARRAY[4,5,6,7,8,9,10,1,2,3,4,5]),(3,ARRAY[6,7,8,9,1,2,3,4,5,6,7,8]),
 (4,ARRAY[9,10,1,2,3,4,5,6,7,8,9,1]),(5,ARRAY[2,3,4,5,6,7,8,9,10,1,2,3]),
 (6,ARRAY[4,5,6,7,8,9,1,2,3,4,5,6])
), assignment_rows AS (
 SELECT 100000+d.day_offset*12+s.slot_no shift_id,person.username
 FROM day_groups d CROSS JOIN generate_series(1,12) s(slot_no)
 JOIN guard_groups g ON g.group_no=d.groups[s.slot_no]
 CROSS JOIN LATERAL (VALUES(g.first_user),(g.second_user)) person(username)
)
INSERT INTO guard_assignments (guard_shift_id,soldier_id,acknowledged_at,status,result_condition,result_content,incident_note,completed_at,created_at,updated_at)
SELECT a.shift_id,u.id,NULL,'ASSIGNED',NULL,NULL,NULL,NULL,'2026-11-20 08:00+07','2026-11-20 08:00+07'
FROM assignment_rows a JOIN app_users u ON u.username=a.username;

INSERT INTO work_schedules (id,schedule_type,title,week_start_date,week_end_date,scope_area,general_note,status,created_by_id,created_at,updated_at) VALUES
 (2001,'WEEKLY_WORK','Lịch công tác tuần 4 tháng 11 của bDQTT','2026-11-23','2026-11-29',NULL,
  'Lịch trực có thể thay đổi khi có nhiệm vụ đột xuất của Ban CHQS phường./.','PUBLISHED',(SELECT id FROM app_users WHERE username='chihuy'),'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2002,'AREA_MONITORING','Lịch theo dõi tình hình trên địa bàn phường Bắc Cam Ranh của bDQTT','2026-11-23','2026-11-29','Phường Bắc Cam Ranh',
  'Quá trình tham gia giao thông phải chấp hành nghiêm các quy định (đồng chí nào không có bằng lái thì ngồi sau), nắm chắc tình hình trên địa bàn kịp thời báo cáo cấp trên, trường hợp khẩn cấp phải báo cáo ngay. Khi về viết vào sổ nắm tình hình như đã triển khai.','PUBLISHED',(SELECT id FROM app_users WHERE username='chihuy'),'2026-11-20 08:00+07','2026-11-20 08:00+07');

INSERT INTO work_items
 (id,work_schedule_id,work_date,period,start_time,end_time,all_day,content,leader,participants_description,location,preparation,duty_leader,note,sort_order,created_at,updated_at)
VALUES
 (2101,2001,'2026-11-23','MORNING','06:45','07:30',FALSE,'Chào cờ đầu tuần, duyệt đội ngũ','PCHT','Toàn cơ quan, bDQTT','Sân trước Ban CHQS',NULL,'A1','PCHT, CTVP',1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2102,2001,'2026-11-23','MORNING','07:30','11:00',FALSE,'Học tập, công tác','bt','bDQTT','Đơn vị',NULL,'A1',NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2103,2001,'2026-11-23','AFTERNOON','13:30','17:00',FALSE,'Học tập, công tác','bt','bDQTT','Đơn vị',NULL,'A1',NULL,3,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2104,2001,'2026-11-23','EVENING','18:30','19:00',FALSE,'Sinh hoạt tổ đoàn kết','bt','bDQTT','Sân trước Ban CHQS',NULL,'At',NULL,4,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2105,2001,'2026-11-23','EVENING','19:00','21:00',FALSE,'Đọc báo, nghe tin, xem truyền hình','bt','bDQTT','Phòng sinh hoạt tập trung',NULL,'TBb: Phước',NULL,5,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2106,2001,'2026-11-24','ALL_DAY',NULL,NULL,TRUE,'Nghĩ Lễ ngày Văn hóa Việt Nam','PCHT',NULL,'Tại đơn vị',NULL,'TBb: H.Duy','PCHT, CTVP',1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2107,2001,'2026-11-25','MORNING','07:00','07:30',FALSE,'Giao ban cơ quan','PCHT','Cán bộ cơ quan, bDQTT','Phòng giao ban',NULL,'A3','PCHT, CTVP',1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2108,2001,'2026-11-25','MORNING','08:00','11:00',FALSE,'Hội nghị tuyên truyền nhận diện các thủ đoạn lừa đảo và phòng, chống tội phạm lừa đảo trên không gian mạng','UBND','Cán bộ cơ quan, bDQTT','Hội trường Ủy ban','Đ/c Long',NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2109,2001,'2026-11-25','AFTERNOON','14:00','17:00',FALSE,'Tổ chức quán triệt NQ27-NQ/TW; Chỉ thị số 15-CT/TW và Chương trình hành động số 36-Ctr/TU của BTV Tỉnh ủy và các văn bản cấp trên','CTV phó','Cán bộ cơ quan, bDQTT','Hội trường Ban Chỉ huy','Đ/c Đức',NULL,NULL,3,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2110,2001,'2026-11-25','EVENING','18:30','19:00',FALSE,'Sinh hoạt tổ đoàn kết','bt','bDQTT','Sân trước Ban CHQS',NULL,'At',NULL,4,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2111,2001,'2026-11-25','EVENING','19:00','21:00',FALSE,'Sinh hoạt trung đội','bt','bDQTT','Phòng sinh hoạt tập trung',NULL,'TBb: Dũng',NULL,5,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2112,2001,'2026-11-26','MORNING','07:00','07:30',FALSE,'Giao ban cơ quan','PCHT','Cán bộ cơ quan, bDQTT','Phòng giao ban',NULL,'A1','PCHT, CTVP',1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2113,2001,'2026-11-26','MORNING','07:30','09:30',FALSE,'Xây dựng báo cáo tuần cho Đảng ủy, UBND báo cáo trước 09h30','PCHT','Cán bộ cơ quan, bDQTT','Phòng làm việc',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2114,2001,'2026-11-26','MORNING','06:45','11:00',FALSE,'Học tập, công tác','bt','bDQTT','Đơn vị',NULL,'A1',NULL,3,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2115,2001,'2026-11-26','AFTERNOON','13:30','17:00',FALSE,'Học tập, công tác','bt','bDQTT','Đơn vị',NULL,'A1',NULL,4,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2116,2001,'2026-11-26','AFTERNOON','16:30','18:00',FALSE,'Bảo quản vũ khí trang bị kỹ thuật','PCHT','Cơ quan, bDQTT','Kho vũ khí Ban CHQS phường',NULL,'bDQTT',NULL,5,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2117,2001,'2026-11-26','EVENING','18:30','19:00',FALSE,'Sinh hoạt tổ đoàn kết','bt','bDQTT','Sân trước Ban CHQS',NULL,'At',NULL,6,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2118,2001,'2026-11-26','EVENING','19:00','21:00',FALSE,'Đọc báo, nghe tin, xem truyền hình','bt','bDQTT','Phòng sinh hoạt tập trung',NULL,'TBb: Toàn',NULL,7,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2119,2001,'2026-11-27','MORNING','07:00','07:30',FALSE,'Giao ban cơ quan','PCHT','Cán bộ cơ quan, bDQTT','Phòng giao ban',NULL,'A2','PCHT, CTVP',1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2120,2001,'2026-11-27','MORNING','06:45','11:00',FALSE,'Học tập, công tác','PCHT','Toàn cơ quan','Tại đơn vị',NULL,'A2',NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2121,2001,'2026-11-27','AFTERNOON','13:30','17:00',FALSE,'Luyện tập phương án bảo vệ đơn vị','PCHT','Cán bộ cơ quan, bDQTT','Sân đơn vị','Đ/c Long',NULL,NULL,3,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2122,2001,'2026-11-27','EVENING','18:30','19:00',FALSE,'Sinh hoạt tổ đoàn kết','bt','bDQTT','Sân trước Ban CHQS',NULL,'At',NULL,4,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2123,2001,'2026-11-27','EVENING','19:00','21:00',FALSE,'Đọc báo, nghe tin, xem truyền hình','bt','bDQTT','Phòng sinh hoạt tập trung',NULL,'TBb: Đ.Tâm',NULL,5,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2124,2001,'2026-11-28','ALL_DAY',NULL,NULL,TRUE,'Thực hiện chế độ ngày nghỉ, duy trì trực SSCĐ theo kế hoạch','PCHT','Toàn cơ quan','Ban CHQS phường',NULL,'TBb: Hưng','PCHT',1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2125,2001,'2026-11-28','ALL_DAY',NULL,NULL,TRUE,'Trực SSCĐ 80 năm ngày thành lập Đảng bộ Quân khu','PCHT','Theo kế hoạch','Tại đơn vị',NULL,'bDQTT',NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2126,2001,'2026-11-28','MORNING','10:00','11:30',FALSE,'Tổ chức xem Chương trình truyền hình “Chiến sĩ – Đường tới vinh quang”','bt','bDQTT','Phòng sinh hoạt tập trung',NULL,'A3',NULL,3,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2127,2001,'2026-11-28','MORNING','07:00','09:00',FALSE,'Tổng dọn vệ sinh doanh trại',NULL,'bDQTT','Ban CHQS phường',NULL,'bDQTT',NULL,4,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (2128,2001,'2026-11-29','ALL_DAY',NULL,NULL,TRUE,'Thực hiện chế độ ngày nghỉ, duy trì trực SSCĐ theo kế hoạch','PCHT','Toàn cơ quan','Ban CHQS phường',NULL,'TBb: Đạt','PCHT',1,'2026-11-20 08:00+07','2026-11-20 08:00+07');

INSERT INTO work_item_assignments (work_item_id,soldier_id,created_at,updated_at)
SELECT wi.id,u.id,'2026-11-20 08:00+07','2026-11-20 08:00+07' FROM work_items wi CROSS JOIN app_users u
WHERE wi.work_schedule_id=2001 AND u.role='SOLDIER'
 AND (wi.participants_description ILIKE '%bDQTT%' OR wi.participants_description ILIKE '%Toàn cơ quan%');

-- Lịch theo dõi tình hình địa bàn theo đúng biểu mẫu tuần 23/11/2026 - 29/11/2026.
INSERT INTO work_items
 (id,work_schedule_id,work_date,period,start_time,end_time,all_day,content,leader,participants_description,location,preparation,duty_leader,note,sort_order,created_at,updated_at)
VALUES
 (3001,2002,'2026-11-23','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Dương Thế Hoàng, Võ Thành Tâm','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3002,2002,'2026-11-23','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Trần Đình Hoàng Nhật, Nguyễn Hải Đăng','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3003,2002,'2026-11-24','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Nguyễn Gia Hưng, Thái Tấn Toàn','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3004,2002,'2026-11-24','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Võ Ngọc Sơn, Nguyễn Đức Huy','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3005,2002,'2026-11-25','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Nguyễn Thông Thiên, Trịnh Ngọc Duy','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3006,2002,'2026-11-25','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Phạm Hoàng Châu, Phan Văn Phước','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3007,2002,'2026-11-26','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Nguyễn Ngọc Duy, Lê Hữu Đạt','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3008,2002,'2026-11-26','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Thái Minh Trọng, Trần Ngọc Sang','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3009,2002,'2026-11-27','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Nguyễn Hải Đăng, Dương Thế Hoàng','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3010,2002,'2026-11-27','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Võ Thành Tâm, Nguyễn Gia Hưng','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3011,2002,'2026-11-28','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Dương Đại Phát, Nguyễn Quốc Anh','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3012,2002,'2026-11-28','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Bùi Khánh Dũng, Trần Đình Hoàng Nhật','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3013,2002,'2026-11-29','MORNING','06:45','07:30',FALSE,'Nắm tình hình trên địa bàn',NULL,'Thái Tấn Toàn, Võ Ngọc Sơn','Phường Bắc Cam Ranh',NULL,NULL,NULL,1,'2026-11-20 08:00+07','2026-11-20 08:00+07'),
 (3014,2002,'2026-11-29','AFTERNOON','16:00','17:00',FALSE,'Nắm tình hình trên địa bàn',NULL,'Nguyễn Đức Huy, Phạm Hoàng Châu','Phường Bắc Cam Ranh',NULL,NULL,NULL,2,'2026-11-20 08:00+07','2026-11-20 08:00+07');

WITH area_assignments(item_id,username) AS (
 VALUES (3001,'chiensi15'),(3001,'chiensi03'),(3002,'chiensi06'),(3002,'chiensi05'),
  (3003,'chiensi16'),(3003,'chiensi13'),(3004,'chiensi02'),(3004,'chiensi14'),
  (3005,'chiensi17'),(3005,'chiensi09'),(3006,'chiensi04'),(3006,'chiensi08'),
  (3007,'chiensi18'),(3007,'chiensi01'),(3008,'chiensi10'),(3008,'chiensi07'),
  (3009,'chiensi05'),(3009,'chiensi15'),(3010,'chiensi03'),(3010,'chiensi16'),
  (3011,'chiensi11'),(3011,'chiensi12'),(3012,'chiensi19'),(3012,'chiensi06'),
  (3013,'chiensi13'),(3013,'chiensi02'),(3014,'chiensi14'),(3014,'chiensi04')
)
INSERT INTO work_item_assignments (work_item_id,soldier_id,created_at,updated_at)
SELECT a.item_id,u.id,'2026-11-20 08:00+07','2026-11-20 08:00+07'
FROM area_assignments a JOIN app_users u ON u.username=a.username;

INSERT INTO notifications
 (recipient_id,title,content,type,reference_type,reference_id,event_key,created_at,updated_at)
SELECT u.id,'Đã phân công lịch gác tuần',
 'Đồng chí đã được phân công lịch gác cổng tuần 23/11/2026 - 29/11/2026.',
 'GUARD_ASSIGNED','GUARD_SHIFT',MIN(ga.guard_shift_id),
 'seed-guard-week-2026-11-23-user-'||u.id,'2026-11-20 08:00+07','2026-11-20 08:00+07'
FROM app_users u JOIN guard_assignments ga ON ga.soldier_id=u.id
WHERE u.role='SOLDIER' GROUP BY u.id;

INSERT INTO activity_logs (actor_id,action,target_type,target_id,description,created_at)
VALUES
 ((SELECT id FROM app_users WHERE username='chihuy'),'WORK_SCHEDULE_CREATED','WORK_SCHEDULE',2001,'Đã nhập lịch công tác tuần 23/11/2026 - 29/11/2026 từ biểu mẫu.', '2026-11-20 08:00+07'),
 ((SELECT id FROM app_users WHERE username='chihuy'),'WORK_SCHEDULE_CREATED','WORK_SCHEDULE',2002,'Đã nhập lịch theo dõi tình hình địa bàn tuần 23/11/2026 - 29/11/2026 từ biểu mẫu.', '2026-11-20 08:00+07'),
 ((SELECT id FROM app_users WHERE username='chihuy'),'GUARD_CREATED','GUARD_SHIFT',100001,'Đã nhập lịch gác cổng gồm 84 ca theo biểu mẫu tuần 23/11/2026 - 29/11/2026.', '2026-11-20 08:00+07');

SELECT setval(pg_get_serial_sequence('guard_shifts','id'),(SELECT MAX(id) FROM guard_shifts),TRUE);
SELECT setval(pg_get_serial_sequence('work_schedules','id'),(SELECT MAX(id) FROM work_schedules),TRUE);
SELECT setval(pg_get_serial_sequence('work_items','id'),(SELECT MAX(id) FROM work_items),TRUE);
SELECT setval(pg_get_serial_sequence('squads','id'),(SELECT MAX(id) FROM squads),TRUE);
SELECT setval(pg_get_serial_sequence('duty_tags','id'),(SELECT MAX(id) FROM duty_tags),TRUE);
COMMIT;

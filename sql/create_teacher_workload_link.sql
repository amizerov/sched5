USE [msu_sched];
GO

IF OBJECT_ID(N'dbo.TeacherWorkloadLink', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TeacherWorkloadLink
    (
        faculty_nfirm int NOT NULL,
        workload_teacher_id int NOT NULL,
        workload_department_id int NOT NULL,
        prepod_id int NOT NULL,
        linked_by bigint NOT NULL,
        linked_at datetime2(3) NOT NULL CONSTRAINT DF_TeacherWorkloadLink_linked_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_TeacherWorkloadLink PRIMARY KEY (faculty_nfirm, workload_teacher_id, workload_department_id),
        CONSTRAINT FK_TeacherWorkloadLink_Prepod FOREIGN KEY (prepod_id) REFERENCES dbo.Prepod(id)
    );
END;

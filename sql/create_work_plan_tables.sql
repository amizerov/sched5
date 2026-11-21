USE msu_sched;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

/*
  Локальная модель рабочих планов АИС «Расписание».

  Источником одной и той же модели может быть:
  - комплект из шести XML-файлов штатной выгрузки NewStud;
  - нормализованный JSON, полученный из Excel или другой учебной системы;
  - ручной служебный импорт.

  Внешние ключи источника хранятся как строки. Новые планы не получают
  фиктивные NFirm, educ_plan_id, sub_plan_id или comp_term_id. Существующая
  dbo.x_Series_PlanLoad остаётся legacy-связью и этим скриптом не меняется.

  XML NewStud сначала сохраняется без потерь в таблицах WorkPlanSource*,
  повторяющих ключи и поля экспортируемых сущностей. WorkPlanPart,
  WorkPlanItem и WorkPlanLoad являются нормализованной проекцией для
  расписания, а не заменой исходного слоя.

  Скрипт только создаёт пустые таблицы и индексы. Он не импортирует данные
  и не изменяет существующие Series, Schedule, Audience или учебные планы.
*/

IF OBJECT_ID(N'dbo.Facultet', N'U') IS NULL
   OR OBJECT_ID(N'dbo.Educ_Level', N'U') IS NULL
   OR OBJECT_ID(N'dbo.Educ_Form', N'U') IS NULL
   OR OBJECT_ID(N'dbo.Subject', N'U') IS NULL
   OR OBJECT_ID(N'dbo.ClassType', N'U') IS NULL
   OR OBJECT_ID(N'dbo.Audience', N'U') IS NULL
   OR OBJECT_ID(N'dbo.Series', N'U') IS NULL
BEGIN
    RAISERROR(N'Не найдены обязательные таблицы msu_sched: Facultet, Educ_Level, Educ_Form, Subject, ClassType, Audience или Series.', 16, 1);
    RETURN;
END;
GO

IF OBJECT_ID(N'dbo.WorkPlan', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlan
    (
        id INT IDENTITY(1, 1) NOT NULL,
        faculty_id INT NOT NULL,
        source_namespace NVARCHAR(120) NOT NULL,
        external_key NVARCHAR(200) NOT NULL,
        display_name NVARCHAR(500) NOT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_WorkPlan_is_active DEFAULT (1),
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_WorkPlan_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_WorkPlan_updated_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_WorkPlan PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlan_Facultet FOREIGN KEY (faculty_id)
            REFERENCES dbo.Facultet(id),
        CONSTRAINT UQ_WorkPlan_source UNIQUE (source_namespace, external_key),
        CONSTRAINT CK_WorkPlan_source_namespace CHECK (LEN(LTRIM(RTRIM(source_namespace))) > 0),
        CONSTRAINT CK_WorkPlan_external_key CHECK (LEN(LTRIM(RTRIM(external_key))) > 0),
        CONSTRAINT CK_WorkPlan_display_name CHECK (LEN(LTRIM(RTRIM(display_name))) > 0)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlan')
      AND name = N'IX_WorkPlan_faculty_active'
)
BEGIN
    CREATE INDEX IX_WorkPlan_faculty_active
        ON dbo.WorkPlan (faculty_id, is_active, id)
        INCLUDE (display_name, source_namespace, external_key);
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanVersion', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanVersion
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_id INT NOT NULL,
        external_version_key NVARCHAR(120) NOT NULL,
        plan_name NVARCHAR(500) NOT NULL,
        academic_year_start INT NULL,
        education_level_id INT NULL,
        education_form_id INT NULL,
        academic_hour_minutes INT NULL,
        source_unit_name NVARCHAR(100) NULL,
        source_unit_minutes INT NULL,

        source_type VARCHAR(20) NOT NULL,
        format_version NVARCHAR(20) NOT NULL,
        delivery_mode VARCHAR(10) NOT NULL,
        source_document_name NVARCHAR(500) NULL,
        source_document_sha256 CHAR(64) NULL,
        content_sha256 CHAR(64) NOT NULL,
        source_generated_at DATETIME2(0) NULL,

        [status] VARCHAR(20) NOT NULL CONSTRAINT DF_WorkPlanVersion_status DEFAULT ('draft'),
        warning_count INT NOT NULL CONSTRAINT DF_WorkPlanVersion_warning_count DEFAULT (0),
        import_note NVARCHAR(1000) NULL,
        imported_at DATETIME2(0) NOT NULL CONSTRAINT DF_WorkPlanVersion_imported_at DEFAULT (SYSUTCDATETIME()),
        imported_by NVARCHAR(120) NULL,
        activated_at DATETIME2(0) NULL,

        CONSTRAINT PK_WorkPlanVersion PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanVersion_WorkPlan FOREIGN KEY (work_plan_id)
            REFERENCES dbo.WorkPlan(id),
        CONSTRAINT FK_WorkPlanVersion_EducLevel FOREIGN KEY (education_level_id)
            REFERENCES dbo.Educ_Level(id),
        CONSTRAINT FK_WorkPlanVersion_EducForm FOREIGN KEY (education_form_id)
            REFERENCES dbo.Educ_Form(id),
        CONSTRAINT UQ_WorkPlanVersion_external UNIQUE (work_plan_id, external_version_key),
        CONSTRAINT UQ_WorkPlanVersion_content UNIQUE (work_plan_id, content_sha256),
        CONSTRAINT CK_WorkPlanVersion_external_key CHECK (LEN(LTRIM(RTRIM(external_version_key))) > 0),
        CONSTRAINT CK_WorkPlanVersion_plan_name CHECK (LEN(LTRIM(RTRIM(plan_name))) > 0),
        CONSTRAINT CK_WorkPlanVersion_academic_year CHECK
            (academic_year_start IS NULL OR academic_year_start BETWEEN 1900 AND 2200),
        CONSTRAINT CK_WorkPlanVersion_academic_hour CHECK
            (academic_hour_minutes IS NULL OR academic_hour_minutes > 0),
        CONSTRAINT CK_WorkPlanVersion_source_unit CHECK
            (source_unit_minutes IS NULL OR source_unit_minutes > 0),
        CONSTRAINT CK_WorkPlanVersion_source_type CHECK (source_type IN ('file', 'database', 'manual')),
        CONSTRAINT CK_WorkPlanVersion_format_version CHECK (LEN(LTRIM(RTRIM(format_version))) > 0),
        CONSTRAINT CK_WorkPlanVersion_delivery_mode CHECK (delivery_mode IN ('snapshot', 'patch')),
        CONSTRAINT CK_WorkPlanVersion_status CHECK ([status] IN ('draft', 'active', 'superseded', 'rejected')),
        CONSTRAINT CK_WorkPlanVersion_warning_count CHECK (warning_count >= 0),
        CONSTRAINT CK_WorkPlanVersion_source_hash CHECK
        (
            source_document_sha256 IS NULL OR LEN(source_document_sha256) = 64
        ),
        CONSTRAINT CK_WorkPlanVersion_content_hash CHECK (LEN(content_sha256) = 64)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanVersion')
      AND name = N'IX_WorkPlanVersion_plan_status'
)
BEGIN
    CREATE INDEX IX_WorkPlanVersion_plan_status
        ON dbo.WorkPlanVersion (work_plan_id, [status], academic_year_start)
        INCLUDE (external_version_key, plan_name, education_level_id, education_form_id);
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanCohort', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanCohort
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        external_key NVARCHAR(200) NOT NULL,
        admission_year INT NOT NULL,
        source_plan_year_id INT NULL,
        ready_term_no INT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_WorkPlanCohort_is_active DEFAULT (1),

        CONSTRAINT PK_WorkPlanCohort PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanCohort_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT UQ_WorkPlanCohort_external UNIQUE (work_plan_version_id, external_key),
        CONSTRAINT UQ_WorkPlanCohort_year UNIQUE (work_plan_version_id, admission_year),
        CONSTRAINT CK_WorkPlanCohort_external CHECK (LEN(LTRIM(RTRIM(external_key))) > 0),
        CONSTRAINT CK_WorkPlanCohort_year CHECK (admission_year BETWEEN 1900 AND 2200),
        CONSTRAINT CK_WorkPlanCohort_ready_term CHECK (ready_term_no IS NULL OR ready_term_no >= 0)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanVersion')
      AND name = N'UX_WorkPlanVersion_active'
)
BEGIN
    CREATE UNIQUE INDEX UX_WorkPlanVersion_active
        ON dbo.WorkPlanVersion (work_plan_id)
        WHERE [status] = 'active';
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceFile', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceFile
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        file_kind VARCHAR(30) NOT NULL,
        file_name NVARCHAR(500) NOT NULL,
        root_element NVARCHAR(80) NOT NULL,
        row_element NVARCHAR(80) NOT NULL,
        file_sha256 CHAR(64) NOT NULL,
        row_count INT NOT NULL,
        payload_xml NVARCHAR(MAX) NOT NULL,
        imported_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_WorkPlanSourceFile_imported_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_WorkPlanSourceFile PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceFile_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT UQ_WorkPlanSourceFile_kind UNIQUE (work_plan_version_id, file_kind),
        CONSTRAINT CK_WorkPlanSourceFile_kind CHECK
        (
            file_kind IN
            (
                'plan',
                'subject_name',
                'subject_order',
                'graph',
                'comp_term',
                'comp_account',
                'sub_plan',
                'plan_year_enter',
                'num_week',
                'bloc',
                'educ_account',
                'educ_stage',
                'term_grad',
                'spec_treat',
                'sub_plan_spec',
                'special_sub_plan'
            )
        ),
        CONSTRAINT CK_WorkPlanSourceFile_name CHECK (LEN(LTRIM(RTRIM(file_name))) > 0),
        CONSTRAINT CK_WorkPlanSourceFile_root CHECK (LEN(LTRIM(RTRIM(root_element))) > 0),
        CONSTRAINT CK_WorkPlanSourceFile_row CHECK (LEN(LTRIM(RTRIM(row_element))) > 0),
        CONSTRAINT CK_WorkPlanSourceFile_hash CHECK (LEN(file_sha256) = 64),
        CONSTRAINT CK_WorkPlanSourceFile_count CHECK (row_count >= 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceSubject', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceSubject
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_nfirm INT NOT NULL,
        source_subject_id INT NOT NULL,
        full_name NVARCHAR(500) NOT NULL,
        english_name NVARCHAR(500) NULL,
        is_update BIT NOT NULL,
        source_created_at DATETIME2(0) NULL,
        source_changed_at DATETIME2(0) NULL,

        CONSTRAINT PK_WorkPlanSourceSubject PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceSubject_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT UQ_WorkPlanSourceSubject_source UNIQUE
            (work_plan_version_id, source_nfirm, source_subject_id),
        CONSTRAINT CK_WorkPlanSourceSubject_name CHECK (LEN(LTRIM(RTRIM(full_name))) > 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceSubjectOrder', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceSubjectOrder
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_nfirm INT NOT NULL,
        source_order_id INT NOT NULL,
        source_plan_id INT NOT NULL,
        subject_source_nfirm INT NOT NULL,
        source_subject_id INT NOT NULL,
        source_diplom_on_id INT NULL,
        source_block_id INT NULL,
        order_no INT NULL,
        is_substitution BIT NOT NULL,
        sup_property INT NULL,
        source_subject_head_id INT NULL,
        source_head_type_id INT NULL,
        source_argument_id INT NULL,

        CONSTRAINT PK_WorkPlanSourceSubjectOrder PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceSubjectOrder_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT FK_WorkPlanSourceSubjectOrder_Subject FOREIGN KEY
            (work_plan_version_id, subject_source_nfirm, source_subject_id)
            REFERENCES dbo.WorkPlanSourceSubject
                (work_plan_version_id, source_nfirm, source_subject_id),
        CONSTRAINT UQ_WorkPlanSourceSubjectOrder_source UNIQUE
            (work_plan_version_id, source_nfirm, source_order_id)
    );
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceTermGrad', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceTermGrad
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_term_grad_id INT NOT NULL,
        term_name NVARCHAR(100) NOT NULL,
        term_grad_code INT NOT NULL,

        CONSTRAINT PK_WorkPlanSourceTermGrad PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceTermGrad_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT UQ_WorkPlanSourceTermGrad_source UNIQUE
            (work_plan_version_id, source_term_grad_id),
        CONSTRAINT CK_WorkPlanSourceTermGrad_name CHECK (LEN(LTRIM(RTRIM(term_name))) > 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceGraph', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceGraph
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_nfirm INT NOT NULL,
        source_graph_id INT NOT NULL,
        source_plan_id INT NOT NULL,
        source_week_id INT NOT NULL,
        source_term_grad_id INT NULL,
        source_education_stage_id INT NOT NULL,
        course_no INT NOT NULL,
        term_no INT NOT NULL,
        stage_no INT NOT NULL,
        duration_weeks INT NOT NULL,

        CONSTRAINT PK_WorkPlanSourceGraph PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceGraph_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT FK_WorkPlanSourceGraph_TermGrad FOREIGN KEY
            (work_plan_version_id, source_term_grad_id)
            REFERENCES dbo.WorkPlanSourceTermGrad
                (work_plan_version_id, source_term_grad_id),
        CONSTRAINT UQ_WorkPlanSourceGraph_source UNIQUE
            (work_plan_version_id, source_nfirm, source_graph_id),
        CONSTRAINT CK_WorkPlanSourceGraph_course CHECK (course_no > 0),
        CONSTRAINT CK_WorkPlanSourceGraph_term CHECK (term_no >= 0),
        CONSTRAINT CK_WorkPlanSourceGraph_stage CHECK (stage_no > 0),
        CONSTRAINT CK_WorkPlanSourceGraph_duration CHECK (duration_weeks >= 0)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanSourceGraph')
      AND name = N'IX_WorkPlanSourceGraph_term'
)
BEGIN
    CREATE INDEX IX_WorkPlanSourceGraph_term
        ON dbo.WorkPlanSourceGraph
            (work_plan_version_id, course_no, term_no, source_education_stage_id, stage_no);
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceSubPlan', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceSubPlan
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_nfirm INT NOT NULL,
        source_sub_plan_id INT NOT NULL,
        source_plan_id INT NOT NULL,
        sub_plan_no INT NOT NULL,
        short_name NVARCHAR(500) NOT NULL,
        full_name NVARCHAR(1000) NULL,
        english_name NVARCHAR(1000) NULL,
        source_parent_value NVARCHAR(500) NULL,
        is_external INT NOT NULL,

        CONSTRAINT PK_WorkPlanSourceSubPlan PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceSubPlan_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT UQ_WorkPlanSourceSubPlan_source UNIQUE
            (work_plan_version_id, source_nfirm, source_sub_plan_id),
        CONSTRAINT CK_WorkPlanSourceSubPlan_number CHECK (sub_plan_no >= 0),
        CONSTRAINT CK_WorkPlanSourceSubPlan_name CHECK (LEN(LTRIM(RTRIM(short_name))) > 0)
    );
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceCompTerm', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceCompTerm
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_nfirm INT NOT NULL,
        source_comp_term_id INT NOT NULL,
        source_order_id INT NOT NULL,
        source_sub_plan_id INT NOT NULL,
        source_num_week_id INT NULL,
        term_no INT NOT NULL,
        begin_admission_year INT NOT NULL,
        end_admission_year INT NOT NULL,
        weeks_count INT NOT NULL,
        lecture_hours DECIMAL(10, 2) NOT NULL,
        seminar_hours DECIMAL(10, 2) NOT NULL,
        laboratory_hours DECIMAL(10, 2) NOT NULL,
        practice_hours DECIMAL(10, 2) NOT NULL,
        individual_hours DECIMAL(10, 2) NOT NULL,
        credit_units DECIMAL(10, 2) NULL,
        component_activity INT NOT NULL,
        substitute_code INT NULL,
        source_special_treatment_id INT NULL,

        CONSTRAINT PK_WorkPlanSourceCompTerm PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceCompTerm_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT FK_WorkPlanSourceCompTerm_Order FOREIGN KEY
            (work_plan_version_id, source_nfirm, source_order_id)
            REFERENCES dbo.WorkPlanSourceSubjectOrder
                (work_plan_version_id, source_nfirm, source_order_id),
        CONSTRAINT FK_WorkPlanSourceCompTerm_SubPlan FOREIGN KEY
            (work_plan_version_id, source_nfirm, source_sub_plan_id)
            REFERENCES dbo.WorkPlanSourceSubPlan
                (work_plan_version_id, source_nfirm, source_sub_plan_id),
        CONSTRAINT UQ_WorkPlanSourceCompTerm_source UNIQUE
            (work_plan_version_id, source_nfirm, source_comp_term_id),
        CONSTRAINT CK_WorkPlanSourceCompTerm_term CHECK (term_no >= 0),
        CONSTRAINT CK_WorkPlanSourceCompTerm_begin_year CHECK
            (begin_admission_year BETWEEN 1900 AND 2200),
        CONSTRAINT CK_WorkPlanSourceCompTerm_end_year CHECK
            (end_admission_year = 0 OR end_admission_year BETWEEN 1900 AND 2200),
        CONSTRAINT CK_WorkPlanSourceCompTerm_weeks CHECK (weeks_count >= 0),
        CONSTRAINT CK_WorkPlanSourceCompTerm_loads CHECK
        (
            lecture_hours >= 0
            AND seminar_hours >= 0
            AND laboratory_hours >= 0
            AND practice_hours >= 0
            AND individual_hours >= 0
            AND credit_units >= 0
        )
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanSourceCompTerm')
      AND name = N'IX_WorkPlanSourceCompTerm_projection'
)
BEGIN
    CREATE INDEX IX_WorkPlanSourceCompTerm_projection
        ON dbo.WorkPlanSourceCompTerm
            (work_plan_version_id, source_sub_plan_id, term_no, begin_admission_year, end_admission_year)
        INCLUDE
            (source_order_id, weeks_count, lecture_hours, seminar_hours,
             laboratory_hours, practice_hours, individual_hours);
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanSourceCompAccount', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanSourceCompAccount
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        source_nfirm INT NOT NULL,
        source_comp_term_id INT NOT NULL,
        source_education_account_id INT NOT NULL,

        CONSTRAINT PK_WorkPlanSourceCompAccount PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanSourceCompAccount_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT FK_WorkPlanSourceCompAccount_CompTerm FOREIGN KEY
            (work_plan_version_id, source_nfirm, source_comp_term_id)
            REFERENCES dbo.WorkPlanSourceCompTerm
                (work_plan_version_id, source_nfirm, source_comp_term_id),
        CONSTRAINT UQ_WorkPlanSourceCompAccount_source UNIQUE
            (work_plan_version_id, source_nfirm, source_comp_term_id, source_education_account_id)
    );
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanPart', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanPart
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_version_id INT NOT NULL,
        external_key NVARCHAR(200) NOT NULL,
        [name] NVARCHAR(500) NOT NULL,
        part_kind VARCHAR(20) NOT NULL,
        includes_common BIT NOT NULL CONSTRAINT DF_WorkPlanPart_includes_common DEFAULT (0),
        sort_order INT NULL,

        CONSTRAINT PK_WorkPlanPart PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanPart_Version FOREIGN KEY (work_plan_version_id)
            REFERENCES dbo.WorkPlanVersion(id),
        CONSTRAINT UQ_WorkPlanPart_external UNIQUE (work_plan_version_id, external_key),
        CONSTRAINT CK_WorkPlanPart_external_key CHECK (LEN(LTRIM(RTRIM(external_key))) > 0),
        CONSTRAINT CK_WorkPlanPart_name CHECK (LEN(LTRIM(RTRIM([name]))) > 0),
        CONSTRAINT CK_WorkPlanPart_kind CHECK (part_kind IN ('common', 'profile', 'track', 'other')),
        CONSTRAINT CK_WorkPlanPart_common_flag CHECK (part_kind <> 'common' OR includes_common = 0)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanPart')
      AND name = N'UX_WorkPlanPart_common'
)
BEGIN
    CREATE UNIQUE INDEX UX_WorkPlanPart_common
        ON dbo.WorkPlanPart (work_plan_version_id)
        WHERE part_kind = 'common';
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanPart')
      AND name = N'IX_WorkPlanPart_version'
)
BEGIN
    CREATE INDEX IX_WorkPlanPart_version
        ON dbo.WorkPlanPart (work_plan_version_id, sort_order, id)
        INCLUDE (external_key, [name], part_kind, includes_common);
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanItem', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanItem
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_part_id INT NOT NULL,
        source_comp_term_id INT NULL,
        external_key NVARCHAR(200) NOT NULL,
        subject_id INT NULL,
        source_subject_key NVARCHAR(200) NULL,
        source_title NVARCHAR(500) NOT NULL,
        block_code NVARCHAR(80) NULL,
        block_name NVARCHAR(300) NULL,
        item_kind VARCHAR(30) NOT NULL CONSTRAINT DF_WorkPlanItem_kind DEFAULT ('discipline'),
        course_no INT NULL,
        semester_no INT NULL,
        term_no INT NULL,
        begin_admission_year INT NULL,
        end_admission_year INT NULL,
        resolution_status VARCHAR(30) NOT NULL,
        sort_order INT NULL,

        CONSTRAINT PK_WorkPlanItem PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanItem_Part FOREIGN KEY (work_plan_part_id)
            REFERENCES dbo.WorkPlanPart(id),
        CONSTRAINT FK_WorkPlanItem_SourceCompTerm FOREIGN KEY (source_comp_term_id)
            REFERENCES dbo.WorkPlanSourceCompTerm(id),
        CONSTRAINT FK_WorkPlanItem_Subject FOREIGN KEY (subject_id)
            REFERENCES dbo.Subject(id),
        CONSTRAINT UQ_WorkPlanItem_external UNIQUE (work_plan_part_id, external_key),
        CONSTRAINT CK_WorkPlanItem_external_key CHECK (LEN(LTRIM(RTRIM(external_key))) > 0),
        CONSTRAINT CK_WorkPlanItem_title CHECK (LEN(LTRIM(RTRIM(source_title))) > 0),
        CONSTRAINT CK_WorkPlanItem_kind CHECK (item_kind IN ('discipline', 'practice', 'elective', 'other')),
        CONSTRAINT CK_WorkPlanItem_course CHECK (course_no IS NULL OR course_no > 0),
        CONSTRAINT CK_WorkPlanItem_semester CHECK (semester_no IS NULL OR semester_no > 0),
        CONSTRAINT CK_WorkPlanItem_term CHECK (term_no IS NULL OR term_no >= 0),
        CONSTRAINT CK_WorkPlanItem_begin_year CHECK
            (begin_admission_year IS NULL OR begin_admission_year BETWEEN 1900 AND 2200),
        CONSTRAINT CK_WorkPlanItem_end_year CHECK
            (end_admission_year IS NULL OR end_admission_year = 0 OR end_admission_year BETWEEN 1900 AND 2200),
        CONSTRAINT CK_WorkPlanItem_resolution CHECK
        (
            resolution_status IN ('resolved', 'requires_resolution', 'ignored')
        ),
        CONSTRAINT CK_WorkPlanItem_resolved_subject CHECK
        (
            resolution_status <> 'resolved' OR subject_id IS NOT NULL
        )
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanItem')
      AND name = N'UX_WorkPlanItem_source_comp_term'
)
BEGIN
    CREATE UNIQUE INDEX UX_WorkPlanItem_source_comp_term
        ON dbo.WorkPlanItem (source_comp_term_id)
        WHERE source_comp_term_id IS NOT NULL;
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanItemControl', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanItemControl
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_item_id INT NOT NULL,
        source_comp_account_id INT NULL,
        external_key NVARCHAR(200) NOT NULL,
        source_account_key NVARCHAR(120) NULL,
        control_code NVARCHAR(80) NULL,
        control_name NVARCHAR(200) NOT NULL,
        sort_order INT NULL,

        CONSTRAINT PK_WorkPlanItemControl PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanItemControl_Item FOREIGN KEY (work_plan_item_id)
            REFERENCES dbo.WorkPlanItem(id),
        CONSTRAINT FK_WorkPlanItemControl_Source FOREIGN KEY (source_comp_account_id)
            REFERENCES dbo.WorkPlanSourceCompAccount(id),
        CONSTRAINT UQ_WorkPlanItemControl_external UNIQUE (work_plan_item_id, external_key),
        CONSTRAINT CK_WorkPlanItemControl_external CHECK (LEN(LTRIM(RTRIM(external_key))) > 0),
        CONSTRAINT CK_WorkPlanItemControl_name CHECK (LEN(LTRIM(RTRIM(control_name))) > 0)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanItemControl')
      AND name = N'UX_WorkPlanItemControl_source'
)
BEGIN
    CREATE UNIQUE INDEX UX_WorkPlanItemControl_source
        ON dbo.WorkPlanItemControl (source_comp_account_id)
        WHERE source_comp_account_id IS NOT NULL;
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanItemControl')
      AND name = N'IX_WorkPlanItemControl_item'
)
BEGIN
    CREATE INDEX IX_WorkPlanItemControl_item
        ON dbo.WorkPlanItemControl (work_plan_item_id, sort_order, id)
        INCLUDE (control_code, control_name, source_account_key);
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanItem')
      AND name = N'IX_WorkPlanItem_part_term'
)
BEGIN
    CREATE INDEX IX_WorkPlanItem_part_term
        ON dbo.WorkPlanItem (work_plan_part_id, course_no, semester_no, sort_order, id)
        INCLUDE (subject_id, source_title, item_kind, resolution_status, term_no);
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanItem')
      AND name = N'IX_WorkPlanItem_subject'
)
BEGIN
    CREATE INDEX IX_WorkPlanItem_subject
        ON dbo.WorkPlanItem (subject_id, resolution_status)
        INCLUDE (work_plan_part_id, course_no, semester_no, source_title);
END;
GO

IF OBJECT_ID(N'dbo.WorkPlanLoad', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkPlanLoad
    (
        id INT IDENTITY(1, 1) NOT NULL,
        work_plan_item_id INT NOT NULL,
        external_key NVARCHAR(200) NOT NULL,
        class_type_id INT NULL,
        source_activity_key NVARCHAR(120) NULL,
        source_activity_name NVARCHAR(200) NULL,
        source_field_code VARCHAR(30) NULL,
        weekly_hours DECIMAL(8, 2) NULL,
        total_hours DECIMAL(10, 2) NULL,
        hours_unit VARCHAR(20) NOT NULL
            CONSTRAINT DF_WorkPlanLoad_hours_unit DEFAULT ('source_unit'),
        is_schedulable BIT NOT NULL
            CONSTRAINT DF_WorkPlanLoad_is_schedulable DEFAULT (1),
        weeks_count INT NULL,
        start_week INT NULL,
        end_week INT NULL,
        start_date DATE NULL,
        end_date DATE NULL,
        resolution_status VARCHAR(30) NOT NULL,

        CONSTRAINT PK_WorkPlanLoad PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_WorkPlanLoad_Item FOREIGN KEY (work_plan_item_id)
            REFERENCES dbo.WorkPlanItem(id),
        CONSTRAINT FK_WorkPlanLoad_ClassType FOREIGN KEY (class_type_id)
            REFERENCES dbo.ClassType(id),
        CONSTRAINT UQ_WorkPlanLoad_external UNIQUE (work_plan_item_id, external_key),
        CONSTRAINT CK_WorkPlanLoad_external_key CHECK (LEN(LTRIM(RTRIM(external_key))) > 0),
        CONSTRAINT CK_WorkPlanLoad_hours CHECK
        (
            (weekly_hours IS NOT NULL AND weekly_hours > 0)
            OR (total_hours IS NOT NULL AND total_hours > 0)
        ),
        CONSTRAINT CK_WorkPlanLoad_weekly_hours CHECK (weekly_hours IS NULL OR weekly_hours > 0),
        CONSTRAINT CK_WorkPlanLoad_total_hours CHECK (total_hours IS NULL OR total_hours > 0),
        CONSTRAINT CK_WorkPlanLoad_hours_unit CHECK
            (hours_unit IN ('source_unit', 'academic_hour', 'clock_hour')),
        CONSTRAINT CK_WorkPlanLoad_weeks CHECK (weeks_count IS NULL OR weeks_count > 0),
        CONSTRAINT CK_WorkPlanLoad_start_week CHECK (start_week IS NULL OR start_week > 0),
        CONSTRAINT CK_WorkPlanLoad_end_week CHECK (end_week IS NULL OR end_week > 0),
        CONSTRAINT CK_WorkPlanLoad_week_range CHECK
        (
            start_week IS NULL OR end_week IS NULL OR end_week >= start_week
        ),
        CONSTRAINT CK_WorkPlanLoad_date_range CHECK
        (
            start_date IS NULL OR end_date IS NULL OR end_date >= start_date
        ),
        CONSTRAINT CK_WorkPlanLoad_resolution CHECK
        (
            resolution_status IN ('resolved', 'requires_resolution', 'ignored')
        ),
        CONSTRAINT CK_WorkPlanLoad_resolved_type CHECK
        (
            resolution_status <> 'resolved'
            OR is_schedulable = 0
            OR class_type_id IS NOT NULL
        )
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.WorkPlanLoad')
      AND name = N'IX_WorkPlanLoad_item_type'
)
BEGIN
    CREATE INDEX IX_WorkPlanLoad_item_type
        ON dbo.WorkPlanLoad (work_plan_item_id, class_type_id, resolution_status)
        INCLUDE (weekly_hours, total_hours, weeks_count, start_week, end_week, start_date, end_date);
END;
GO

IF OBJECT_ID(N'dbo.AudienceWorkPlanPart', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AudienceWorkPlanPart
    (
        id INT IDENTITY(1, 1) NOT NULL,
        audience_id INT NOT NULL,
        work_plan_part_id INT NOT NULL,
        work_plan_cohort_id INT NOT NULL,
        relation_role VARCHAR(20) NOT NULL CONSTRAINT DF_AudienceWorkPlanPart_role DEFAULT ('primary'),
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudienceWorkPlanPart_created_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_AudienceWorkPlanPart PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_AudienceWorkPlanPart_Audience FOREIGN KEY (audience_id)
            REFERENCES dbo.Audience(id),
        CONSTRAINT FK_AudienceWorkPlanPart_Part FOREIGN KEY (work_plan_part_id)
            REFERENCES dbo.WorkPlanPart(id),
        CONSTRAINT FK_AudienceWorkPlanPart_Cohort FOREIGN KEY (work_plan_cohort_id)
            REFERENCES dbo.WorkPlanCohort(id),
        CONSTRAINT UQ_AudienceWorkPlanPart UNIQUE
            (audience_id, work_plan_part_id, work_plan_cohort_id),
        CONSTRAINT CK_AudienceWorkPlanPart_role CHECK (relation_role IN ('primary', 'additional'))
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.AudienceWorkPlanPart')
      AND name = N'IX_AudienceWorkPlanPart_part'
)
BEGIN
    CREATE INDEX IX_AudienceWorkPlanPart_part
        ON dbo.AudienceWorkPlanPart
            (work_plan_part_id, work_plan_cohort_id, relation_role, audience_id);
END;
GO

IF OBJECT_ID(N'dbo.x_Series_WorkPlanLoad', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.x_Series_WorkPlanLoad
    (
        id INT IDENTITY(1, 1) NOT NULL,
        series_id INT NOT NULL,
        work_plan_load_id INT NOT NULL,
        audience_id INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_x_Series_WorkPlanLoad_created_at DEFAULT (SYSUTCDATETIME()),
        created_by NVARCHAR(120) NULL,

        CONSTRAINT PK_x_Series_WorkPlanLoad PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_x_Series_WorkPlanLoad_Series FOREIGN KEY (series_id)
            REFERENCES dbo.Series(id) ON DELETE CASCADE,
        CONSTRAINT FK_x_Series_WorkPlanLoad_Load FOREIGN KEY (work_plan_load_id)
            REFERENCES dbo.WorkPlanLoad(id),
        CONSTRAINT FK_x_Series_WorkPlanLoad_Audience FOREIGN KEY (audience_id)
            REFERENCES dbo.Audience(id),
        CONSTRAINT UQ_x_Series_WorkPlanLoad UNIQUE (series_id, work_plan_load_id, audience_id)
    );
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.x_Series_WorkPlanLoad')
      AND name = N'IX_x_Series_WorkPlanLoad_load_audience'
)
BEGIN
    CREATE INDEX IX_x_Series_WorkPlanLoad_load_audience
        ON dbo.x_Series_WorkPlanLoad (work_plan_load_id, audience_id, series_id);
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.x_Series_WorkPlanLoad')
      AND name = N'IX_x_Series_WorkPlanLoad_series'
)
BEGIN
    CREATE INDEX IX_x_Series_WorkPlanLoad_series
        ON dbo.x_Series_WorkPlanLoad (series_id)
        INCLUDE (work_plan_load_id, audience_id);
END;
GO

SELECT
    table_name = tableRow.[name],
    table_exists = CONVERT(BIT, 1)
FROM sys.tables AS tableRow
WHERE tableRow.schema_id = SCHEMA_ID(N'dbo')
  AND tableRow.[name] IN
  (
      N'WorkPlan',
      N'WorkPlanVersion',
      N'WorkPlanCohort',
      N'WorkPlanSourceFile',
      N'WorkPlanSourceSubject',
      N'WorkPlanSourceSubjectOrder',
      N'WorkPlanSourceTermGrad',
      N'WorkPlanSourceGraph',
      N'WorkPlanSourceSubPlan',
      N'WorkPlanSourceCompTerm',
      N'WorkPlanSourceCompAccount',
      N'WorkPlanPart',
      N'WorkPlanItem',
      N'WorkPlanItemControl',
      N'WorkPlanLoad',
      N'AudienceWorkPlanPart',
      N'x_Series_WorkPlanLoad'
  )
ORDER BY tableRow.[name];
GO

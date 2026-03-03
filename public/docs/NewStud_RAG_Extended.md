
# NewStud — Расширенный RAG-документ для аналитических систем и разработки

Документ предназначен для использования в RAG-системах, Copilot, AI-агентах и разработке интеграций (расписание, нагрузка, витрины данных).

---
# 1. ER-логика связей (концептуальная модель)

## 1.1 Контингент студентов

Educ_Plan  
  ↓  
Plan_Year_Enter (Year_Enter)  
  ↓  
Sub_Plan  
  ↓  
Group_Stud  
  ↓  
Entrant  
  ↓  
Status  

### Ключевой принцип:
Год набора не хранится в Entrant напрямую.
Он определяется через:

Entrant → Group_Stud → Plan_Year_Enter → Year_Enter

---

## 1.2 Академическая нагрузка

Educ_Plan  
  ↓  
Subject_Name_Order  
  ↓  
Comp_Term  

Comp_Term содержит:
- Num_Term (сквозной семестр 1–12)
- Quan_Week
- виды нагрузок
- FK_Sub_Plan

---

## 1.3 Календарная модель

Educ_Plan  
  ↓  
Graph (Term, Duration, FK_Week)  
  ↓  
Num_Week (Date_Week)  

Graph определяет календарные границы семестра.

---

# 2. Правила определения активных студентов

Активный студент — это студент, чей последний статус входит в список:

1, 2, 3, 4, 5, 9

Неактивные:

6 (академ), 7 (отчислен), 8 (окончил)

## SQL-шаблон определения актуального статуса

```sql
WITH LastStatus AS (
    SELECT s.*,
           ROW_NUMBER() OVER (
               PARTITION BY s.FK_Entrant
               ORDER BY s.Status_Date DESC, s.PrK_Status DESC
           ) rn
    FROM Status s
)
SELECT *
FROM LastStatus
WHERE rn = 1
  AND FK_Status_Type IN (1,2,3,4,5,9);
```

---

# 3. Алгоритм получения контингента для расписания

Входные параметры:
- @PlanID
- @Year_Study
- @Num_Term

Шаги:

1. Определить курс:
   Course = CEILING(@Num_Term / 2.0)

2. Определить год набора:
   Year_Enter = @Year_Study - (Course - 1)

3. Найти Plan_Year_Enter по:
   FK_Plan = @PlanID
   Year_Enter = Year_Enter

4. Найти группы:
   Group_Stud.FK_Plan_Year = найденный PrK_Plan_Year

5. Найти студентов:
   Entrant.FK_Group_Stud → Group_Stud

6. Отфильтровать по актуальному статусу

---

# 4. SQL-примеры типовых запросов

## 4.1 Получить активных студентов по плану и семестру

```sql
DECLARE @PlanID INT = 671;
DECLARE @Year_Study INT = 2025;
DECLARE @Num_Term INT = 3;

DECLARE @Course INT = CEILING(@Num_Term / 2.0);
DECLARE @Year_Enter INT = @Year_Study - (@Course - 1);

WITH LastStatus AS (
    SELECT s.*,
           ROW_NUMBER() OVER (
               PARTITION BY s.FK_Entrant
               ORDER BY s.Status_Date DESC, s.PrK_Status DESC
           ) rn
    FROM Status s
)
SELECT e.PrK_Entrant, gs.PrK_Group_Stud
FROM Educ_Plan ep
JOIN Plan_Year_Enter pye ON pye.FK_Plan = ep.PrK_Plan
JOIN Group_Stud gs ON gs.FK_Plan_Year = pye.PrK_Plan_Year
JOIN Entrant e ON e.FK_Group_Stud = gs.PrK_Group_Stud
JOIN LastStatus ls ON ls.FK_Entrant = e.PrK_Entrant AND ls.rn = 1
WHERE ep.PrK_Plan = @PlanID
  AND pye.Year_Enter = @Year_Enter
  AND ls.FK_Status_Type IN (1,2,3,4,5,9);
```

---

## 4.2 Получить нагрузку по семестру

```sql
SELECT sn.Full_Subject_Name,
       ct.Num_Term,
       ct.Quan_Week,
       ct.Lect_Load,
       ct.Sem_Load,
       ct.Lab_Load,
       ct.Pract_Load
FROM Subject_Name_Order sno
JOIN Subject_Name sn ON sn.PrK_Subject_Name = sno.FK_Subject_Name
JOIN Comp_Term ct ON ct.CodOrderID = sno.PrK_Subject_Order
WHERE sno.FK_Plan = @PlanID
  AND ct.Num_Term = @Num_Term;
```

---

# 5. Типичные ошибки данных

## 5.1 Дубли Plan_Year_Enter

Причина:
- один и тот же Year_Enter заведён несколько раз
- разные FK_Insp

Последствие:
- дубли планов
- разное количество студентов

---

## 5.2 Группы без подплана

Group_Stud.FK_Sub_Plan = NULL

Это означает "общая часть".
Нужно корректно обрабатывать такие случаи в расписании.

---

## 5.3 Несогласованность Comp_Term и Graph

Duration в Graph ≠ Quan_Week в Comp_Term.

Это приводит к:
- несовпадению количества недель
- неправильной генерации расписания

---

## 5.4 Студенты без актуального статуса

Если не фильтровать по последнему статусу —
в контингент попадут отчисленные.

---

# 6. Рекомендации для RAG-систем

1. Всегда использовать оконную функцию для статусов.
2. Не использовать Year_Enter напрямую из Entrant.
3. Контингент всегда рассчитывать через Plan_Year_Enter.
4. Нагрузку брать только из Comp_Term.
5. Календарные границы — из Graph.

---

Документ предназначен для использования в:
- n8n AI Agent
- Copilot
- аналитических системах
- документации разработчиков

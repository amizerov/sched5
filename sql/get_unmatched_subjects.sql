SELECT DISTINCT
    ns.NFirm AS faculty_id,
    NULLIF(LTRIM(RTRIM(firm.Firm_Name)), N'') AS faculty_name,
    NULLIF(LTRIM(RTRIM(firm.Short_Name)), N'') AS faculty_short_name,
    LTRIM(RTRIM(ns.Full_Subject_Name)) AS subject_name
FROM NewStud.dbo.Subject_Name ns

LEFT JOIN NewStud.dbo.Firm firm
    ON firm.Nfirm = ns.NFirm

LEFT JOIN nagruzka.dbo.Subject_Name ng
    ON
    LOWER(
        LTRIM(RTRIM(
            REPLACE(
                REPLACE(
                    REPLACE(ns.Full_Subject_Name, NCHAR(160), N' '),
                    N'ё', N'е'
                ),
                N'.', N''
            )
        ))
    ) COLLATE DATABASE_DEFAULT
    =
    LOWER(
        LTRIM(RTRIM(
            REPLACE(
                REPLACE(
                    REPLACE(ng.Full_Subject_Name, NCHAR(160), N' '),
                    N'ё', N'е'
                ),
                N'.', N''
            )
        ))
    ) COLLATE DATABASE_DEFAULT

WHERE ng.Full_Subject_Name IS NULL

ORDER BY
    ns.NFirm,
    subject_name;

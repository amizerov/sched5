# AudienceManager refactor — плоская структура

Все файлы размещаются в одной папке:

```text
app/schedule/audiences/components/AudienceManager.tsx
app/schedule/audiences/components/AudienceRegistryHeader.tsx
app/schedule/audiences/components/AudienceListPanel.tsx
app/schedule/audiences/components/EducationContextCard.tsx
app/schedule/audiences/components/AudienceUsagePopover.tsx
```

Импорты в `AudienceManager.tsx` уже исправлены на:

```ts
import AudienceRegistryHeader from './AudienceRegistryHeader'
import AudienceListPanel from './AudienceListPanel'
import EducationContextCard from './EducationContextCard'
import AudienceUsagePopover from './AudienceUsagePopover'
```

После копирования рекомендуется запустить:

```bash
npm run lint
npm run typecheck
```

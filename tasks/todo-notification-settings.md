# Tasks: notification-settings (spec/SPEC-notification-settings.md)

- [x] **N1 (S)** Schema `NotificationPreference` + migration (RLS deny-all), apply to DEV only
- [x] **N2 (S)** Pure rules `lib/notification-preferences.ts` (groups, defaults, resolve, delivery) with tests
- [x] **N3 (M)** `createNotification` honors preferences (in-app off = no row; push off = row, no push) with tests
- [x] **N4 (M)** `GET/PUT /api/users/me/notification-preferences` (auth, validation, own data only) with tests
- [x] **N5 (M)** Settings page `/settings/notifications`: grouped toggles, optimistic updates
- [ ] **Checkpoint**: dev click-through; then PR (prod migration is run by the owner before merge)

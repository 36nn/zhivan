# Живан

Социальная сеть и мессенджер в реальном времени на Next.js + Supabase (бесплатный старт: 0 ₽).

## Что уже работает
- Вход и регистрация: **Email + пароль** и **Google OAuth**.
- Профили: имя, `@username`, описание, загрузка аватара.
- Друзья: поиск людей, заявки в друзья, принятие/удаление.
- Лента постов: текст, загрузка фото, приватность (**Всем** / **Только друзьям**), лайки, комментарии.
- Мессенджер: личные чаты в реальном времени (Supabase Realtime).
- Мобильная версия и PWA (можно установить на экран телефона).

## Запуск за 5 минут (бесплатно)

### 1. Создай проект в Supabase
1. Зайди на [supabase.com](https://supabase.com) → **New project** (тариф Free).
2. Открой **SQL Editor → New query**, вставь всё содержимое файла `supabase/schema.sql` и нажми **Run**.
3. Перейди в **Settings → API** и скопируй `Project URL` и `anon public` key.

### 2. Настрой локальные переменные
Скопируй `.env.local.example` в `.env.local` и вставь ключи:
```env
NEXT_PUBLIC_SUPABASE_URL=https://ТВОЙ-ПРОЕКТ.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=ТВОЙ-ANON-KEY
```

### 3. Включи вход через Google (бесплатно)
1. В [Google Cloud Console](https://console.cloud.google.com/apis/credentials) создай **OAuth 2.0 Client ID (Web application)**.
2. В **Authorized redirect URIs** добавь:
   `https://ТВОЙ-ПРОЕКТ.supabase.co/auth/v1/callback`
3. В Supabase открой **Authentication → Providers → Google**, включи его и вставь `Client ID` и `Client Secret`.
4. В **Authentication → URL Configuration** укажи `Site URL` (`http://localhost:3000`, а после деплоя — адрес на Vercel) и добавь в `Redirect URLs`:
   `http://localhost:3000/auth/callback`

### 4. Запусти локально
```bash
npm run dev
```
Открой `http://localhost:3000`.

### 5. Выложи в интернет бесплатно (Vercel)
1. Залей проект в GitHub.
2. Зайди на [vercel.com](https://vercel.com) → **Add New Project** → выбери репозиторий.
3. Добавь в **Environment Variables** те же `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Нажми **Deploy**. После деплоя добавь выданный URL (`https://zhivan.vercel.app/auth/callback`) в Supabase → **Authentication → URL Configuration → Redirect URLs**.

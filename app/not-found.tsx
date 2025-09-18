import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-md p-6 text-center">
        <div className="text-6xl mb-4">📄</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          Страница не найдена
        </h1>
        <p className="text-gray-600 mb-6">
          К сожалению, запрашиваемая страница не существует или была перемещена.
        </p>
        <div className="space-y-3">
          <Link
            href="/"
            className="inline-block w-full px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
          >
            Вернуться на главную
          </Link>
          <Link
            href="/schedule"
            className="inline-block w-full px-4 py-2 bg-gray-600 text-white font-medium rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-colors"
          >
            Перейти к расписанию
          </Link>
        </div>
        
        <div className="mt-8 pt-6 border-t border-gray-200">
          <p className="text-sm text-gray-500">
            Нужна помощь? Обратитесь к администратору системы.
          </p>
        </div>
      </div>
    </div>
  )
}
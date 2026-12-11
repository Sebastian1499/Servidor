export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-blue-50 to-indigo-100">
      <div className="text-center">
        <h1 className="mb-4 text-5xl font-bold text-gray-900">
          Inventario App
        </h1>
        <p className="mb-8 text-xl text-gray-600">
          Sistema de gestión para distribuidoras de alimentos
        </p>
        <div className="flex gap-4 justify-center">
          <a
            href="/auth/login"
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            Iniciar Sesión
          </a>
          <a
            href="/auth/register"
            className="rounded-lg border-2 border-blue-600 px-6 py-3 font-semibold text-blue-600 hover:bg-blue-50 transition-colors"
          >
            Registrarse
          </a>
        </div>
      </div>
    </main>
  )
}

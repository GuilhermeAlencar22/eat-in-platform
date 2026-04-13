import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <nav className="flex items-center justify-between px-6 py-4 border-b border-gray-100 max-w-5xl mx-auto w-full">
        <span className="font-semibold text-gray-900 text-sm tracking-tight">Eat In</span>
        <div className="flex items-center gap-4">
          <Link href="/restaurant/login" className="text-sm text-gray-500 hover:text-gray-900 transition-colors">
            Entrar
          </Link>
          <Link
            href="/restaurant/cadastro"
            className="text-sm font-semibold bg-gray-900 text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors"
          >
            Criar conta
          </Link>
        </div>
      </nav>

      <main className="flex-1 flex flex-col items-center justify-center text-center px-6 py-24 max-w-2xl mx-auto">
        <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 leading-tight tracking-tight">
          Operação do restaurante,<br />do pedido ao pagamento.
        </h1>
        <p className="mt-4 text-gray-500 text-lg max-w-lg leading-relaxed">
          QR Code na mesa, cozinha em tempo real, pagamento integrado. Sem garçom intermediando cada etapa.
        </p>
        <div className="mt-8 flex items-center gap-3">
          <Link
            href="/restaurant/cadastro"
            className="bg-gray-900 text-white font-semibold px-6 py-3 rounded-xl text-sm hover:bg-gray-800 transition-colors"
          >
            Começar agora — grátis
          </Link>
          <Link
            href="/restaurant/login"
            className="text-sm text-gray-500 hover:text-gray-900 transition-colors px-4 py-3"
          >
            Já tenho conta
          </Link>
        </div>

        <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6 w-full text-left">
          {[
            { title: 'QR Code na mesa', desc: 'Cliente escaneia e faz o pedido direto. Sem app, sem cadastro.' },
            { title: 'Cozinha em tempo real', desc: 'Pedidos chegam instantaneamente. Status atualizado no celular do cliente.' },
            { title: 'Dashboard operacional', desc: 'Faturamento, mesas ocupadas e itens mais pedidos — ao vivo.' },
          ].map((f) => (
            <div key={f.title} className="border border-gray-100 rounded-xl p-5">
              <p className="font-semibold text-gray-900 text-sm">{f.title}</p>
              <p className="text-gray-400 text-sm mt-1 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-gray-100 py-6 text-center">
        <p className="text-xs text-gray-400">Eat In · Sistema operacional para restaurantes</p>
      </footer>
    </div>
  )
}

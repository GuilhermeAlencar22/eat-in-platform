import Link from 'next/link'
import { Utensils, QrCode, ChefHat, Zap, Star, BarChart3, CreditCard, Users, ArrowRight } from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* NAV */}
      <nav className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white/90 backdrop-blur-sm max-w-6xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-brand-500 rounded-lg flex items-center justify-center">
            <Utensils size={16} className="text-white" />
          </div>
          <span className="font-bold text-gray-900 tracking-tight">Eat In</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/client/login" className="text-sm text-gray-500 hover:text-gray-900 transition-colors font-medium">
            Entrar para pedir
          </Link>
          <Link
            href="/restaurant/login"
            className="text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white px-4 py-2 rounded-lg transition-colors hidden sm:inline-block"
          >
            Painel do restaurante
          </Link>
        </div>
      </nav>

      <main className="flex-1">
        {/* HERO */}
        <section className="flex flex-col items-center justify-center text-center px-6 pt-20 pb-16 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-brand-50 text-brand-600 text-xs font-semibold px-3 py-1.5 rounded-full mb-6 border border-brand-100">
            <Star size={12} className="fill-brand-500" />
            Menos espera. Mais sabor.
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold text-gray-900 leading-[1.1] tracking-tight">
            Peça sem fila.<br />
            <span className="text-brand-500">Gerencie sem dor</span><br />
            de cabeça.
          </h1>

          <p className="mt-5 text-gray-500 text-lg max-w-xl leading-relaxed">
            Do pedido à entrega, tudo em um só lugar. QR Code na mesa, cozinha em tempo real, pagamento integrado.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
            <Link
              href="/client/login"
              className="w-full sm:w-auto bg-brand-500 hover:bg-brand-600 text-white font-semibold px-7 py-3.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2 shadow-sm shadow-brand-200"
            >
              Quero pedir comida
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/restaurant/login"
              className="w-full sm:w-auto bg-gray-900 hover:bg-gray-800 text-white font-semibold px-7 py-3.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
            >
              Sou restaurante
            </Link>
          </div>
        </section>

        {/* EXPERIÊNCIA DO CLIENTE */}
        <section className="bg-gray-50 py-16 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <p className="text-xs font-semibold text-brand-500 uppercase tracking-widest mb-2">Para clientes</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">O jeito inteligente de pedir comida</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { icon: QrCode, title: 'Escaneie o QR', desc: 'Aponte a câmera para a mesa. Sem app, sem download.' },
                { icon: Utensils, title: 'Escolha o que quiser', desc: 'Cardápio completo com fotos e preços. Simples assim.' },
                { icon: CreditCard, title: 'Pague fácil', desc: 'Pix, cartão ou na conta. Tudo no celular.' },
                { icon: Zap, title: 'Receba rápido', desc: 'Pedido direto para a cozinha. Sem esperar garçom.' },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="bg-white border border-gray-100 rounded-2xl p-5 hover:shadow-md transition-shadow">
                  <div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center mb-3">
                    <Icon size={20} className="text-brand-500" />
                  </div>
                  <p className="font-semibold text-gray-900 text-sm">{title}</p>
                  <p className="text-gray-400 text-sm mt-1 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* EXPERIÊNCIA DO RESTAURANTE */}
        <section className="py-16 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-2">Para restaurantes</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">Operação mais eficiente, lucro maior</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { icon: ChefHat, title: 'Cozinha em tempo real', desc: 'Pedidos chegam na hora. Status atualizado automaticamente.' },
                { icon: CreditCard, title: 'Pagamento integrado', desc: 'Receba por Pix e cartão. Controle tudo num painel.' },
                { icon: Star, title: 'Cashback por cliente', desc: 'Fidelize clientes com programa de pontos automático.' },
                { icon: BarChart3, title: 'Dashboard ao vivo', desc: 'Faturamento, mesas e itens mais pedidos em tempo real.' },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="bg-gray-50 border border-gray-100 rounded-2xl p-5 hover:shadow-md transition-shadow">
                  <div className="w-10 h-10 bg-gray-900 rounded-xl flex items-center justify-center mb-3">
                    <Icon size={20} className="text-white" />
                  </div>
                  <p className="font-semibold text-gray-900 text-sm">{title}</p>
                  <p className="text-gray-400 text-sm mt-1 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA FINAL */}
        <section className="bg-gray-900 py-16 px-6">
          <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Coluna cliente */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-8 flex flex-col items-start">
              <div className="w-10 h-10 bg-brand-500 rounded-xl flex items-center justify-center mb-4">
                <Utensils size={20} className="text-white" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Quero pedir comida</h3>
              <p className="text-gray-400 text-sm leading-relaxed mb-6">
                Peça sua comida de forma rápida e simples. Sem filas, sem espera.
              </p>
              <Link
                href="/client/login"
                className="mt-auto w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold px-5 py-3 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
              >
                Entrar como cliente
                <ArrowRight size={15} />
              </Link>
            </div>

            {/* Coluna restaurante */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-8 flex flex-col items-start">
              <div className="w-10 h-10 bg-gray-700 rounded-xl flex items-center justify-center mb-4">
                <Users size={20} className="text-white" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Tenho um restaurante</h3>
              <p className="text-gray-400 text-sm leading-relaxed mb-6">
                Gerencie seu restaurante com eficiência. Pedidos, pagamentos e muito mais.
              </p>
              <div className="mt-auto w-full flex flex-col gap-2">
                <Link
                  href="/restaurant/cadastro"
                  className="w-full bg-white text-gray-900 hover:bg-gray-100 font-semibold px-5 py-3 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
                >
                  Cadastrar restaurante — grátis
                </Link>
                <Link
                  href="/restaurant/login"
                  className="w-full bg-transparent border border-white/20 hover:bg-white/10 text-gray-300 hover:text-white font-medium px-5 py-3 rounded-xl text-sm transition-colors text-center"
                >
                  Já tenho conta — entrar
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 bg-white py-6 text-center">
        <p className="text-xs text-gray-400">© 2025 Eat In · O jeito inteligente de pedir e vender comida</p>
      </footer>
    </div>
  )
}

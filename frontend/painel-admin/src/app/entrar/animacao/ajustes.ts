/**
 * AJUSTES DA ANIMAÇÃO DO LOGIN (26/12/2026). Tudo que dá para regular fica aqui.
 * Tempos em milissegundos. "Largura" é a largura do campo de senha.
 */
export const AJUSTES = {
  /**
   * false = a animação completa roda para todo mundo (pedido do Matheus, 26/12/2026: o Windows dele está
   * com as animações desligadas, como já era no site). true = quem desligou as animações no aparelho
   * vê só fades simples.
   */
  respeitarReduzirMovimento: false,

  /** No máximo quantas bolinhas voam, caem ou formam o ✓. */
  maxBolinhas: 16,

  digitando: {
    letraVisivel: 200, // a letra aparece por este tempo…
    letraEncolhe: 120, // …e leva este tempo para virar bolinha
    afundaMax: 0.07, // o quanto a linha afunda no máximo (parte da largura)
    folgaBotao: 4, // px livres entre a linha e o que vem embaixo do campo
    peso: 7, // quanto maior, mais letras para chegar no afundamento máximo
    balanco: 70, // força da balançada a cada tecla (px por segundo)
    mola: { rigidez: 420, freio: 17 },
    molaEditando: { rigidez: 1200, freio: 65 }, // ao editar no meio da senha: fica reta rápido, sem balançar
  },

  botao: { troca: 200, giro: 700 },

  esperando: { tensao: 0.55 }, // a linha estica: fica com esta parte do afundamento

  erro: {
    afundar: 400,
    pausa: 100,
    profundidade: 0.17, // parte da largura
    bico: 0.8, // 0 = curva redonda, 1 = V
    empurraBotao: 3, // px
    molaVolta: { rigidez: 620, freio: 13 },
    sobe: 550,
    cai: 700,
    quique: 450,
    forcaQuique: 0.2,
    acimaDoCartao: 45, // px acima do cartão no ponto mais alto
    curvaDoArco: 70, // px: o quanto as pontas do arco ficam mais baixas que o meio
    abertura: 0.75, // o quanto se espalham para cada lado (parte da largura do cartão)
    cresce: 1.5,
    mensagem: 1000,
  },

  /** Senha certa: em que momento cada parte termina. */
  certo: {
    afunda: 100,
    some: 250,
    circulo: 550,
    check: 850,
    solido: 950,
    calmaMax: 900, // ✓ parado: espera no máximo isto o computador terminar de montar o painel
    espera: 1200, // daqui para baixo só vale a diferença entre os tempos (a abertura)
    impulso: 1350,
    abre: 1650,
    afundaPx: 7,
    raio: 0.17, // parte da largura do cartão
    encolhe: 0.9,
    minBolinhas: 14, // senha curta: completa até aqui para o ✓ ficar bonito
    desisteDeEsperar: 12_000, // painel não abriu: carrega a página do jeito comum
  },

  preenchimento: {
    email: 300,
    letraSobe: 4,
    inicioSenha: 200, // só quando o e-mail também foi preenchido
    fimSenha: 650,
    entreBolinhas: 25,
    altura: 20,
    queda: 170, // cair + quique de uma bolinha
    assenta: 200,
    apagaAntigo: 100,
    pulso: 1.025,
  },

  fadeSimples: 180, // usado com "reduzir movimento"
} as const;

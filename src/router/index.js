
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/authStore.js'
import { useGameStore } from '../stores/gameStore.js'

import LoginView from '../views/LoginView.vue'
import MenuView from '../views/MenuView.vue'

// Las demás pantallas se cargan solo cuando se abren.
// Así Phaser (la parte más pesada) no se descarga hasta entrar a jugar.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView
    },
    {
      path: '/',
      name: 'menu',
      component: MenuView,
      meta: { requiereLogin: true, permiteInvitado: true }
    },
    {
      path: '/jugar',
      name: 'juego',
      component: () => import('../views/GameView.vue'),
      meta: { requiereLogin: true, permiteInvitado: true }
    },
    {
      // Enlace directo al desafío del día: prepara la partida y abre el juego
      path: '/desafio',
      name: 'desafio',
      meta: { requiereLogin: true, permiteInvitado: true },
      redirect: () => (useGameStore().prepararDesafio() ? { name: 'juego' } : { name: 'menu' })
    },
    {
      path: '/duelo',
      name: 'duelo',
      component: () => import('../views/DuelView.vue'),
      meta: { requiereLogin: true, permiteInvitado: true }
    },
    {
      path: '/ranking',
      name: 'ranking',
      component: () => import('../views/LeaderboardView.vue'),
      meta: { requiereLogin: true }
    },
    {
      path: '/coleccion',
      name: 'coleccion',
      component: () => import('../views/ColeccionView.vue'),
      meta: { requiereLogin: true }
    },
    {
      path: '/perfil',
      name: 'perfil',
      component: () => import('../views/PerfilView.vue'),
      meta: { requiereLogin: true }
    }
  ]
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  await auth.inicializar()

  const invitadoPermitido = to.meta.permiteInvitado && auth.esInvitado

  if (to.meta.requiereLogin && !auth.autenticado && !invitadoPermitido) {
    return {
      name: 'login',
      query: { redirect: to.fullPath }
    }
  }

  return true
})

export default router

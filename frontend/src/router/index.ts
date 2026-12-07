import { createRouter, createWebHistory } from "vue-router";
import CategoryView from "../views/CategoryView.vue";
import FeedView from "../views/FeedView.vue";
import FriendsView from "../views/FriendsView.vue";
import HomeView from "../views/HomeView.vue";
import ItemDetailView from "../views/ItemDetailView.vue";
import LoginView from "../views/LoginView.vue";
import RegisterView from "../views/RegisterView.vue";
import SettingsView from "../views/SettingsView.vue";
import TierCategoryView from "../views/TierCategoryView.vue";
import TierListView from "../views/TierListView.vue";
import UserProfileView from "../views/UserProfileView.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    return { top: 0, behavior: "smooth" };
  },
  routes: [
    {
      path: "/",
      name: "home",
      component: HomeView,
    },
    {
      path: "/items/:slug",
      name: "category-items",
      component: CategoryView,
      props: true,
    },
    {
      path: "/item/:id",
      name: "item-detail",
      component: ItemDetailView,
      props: true,
    },
    {
      path: "/user/:username",
      name: "user-profile",
      component: UserProfileView,
      props: true,
    },
    {
      path: "/friends",
      name: "friends",
      component: FriendsView,
      meta: { requiresAuth: true },
    },
    {
      path: "/feed",
      name: "feed",
      component: FeedView,
      meta: { requiresAuth: true },
    },
    {
      path: "/settings",
      name: "settings",
      component: SettingsView,
      meta: { requiresAuth: true },
    },
    {
      path: "/tiers/:slug",
      name: "tier-category",
      component: TierCategoryView,
      props: true,
    },
    {
      path: "/tierlist/:id",
      name: "tier-list",
      component: TierListView,
      props: true,
    },
    {
      path: "/login",
      name: "login",
      component: LoginView,
      meta: { guestOnly: true },
    },
    {
      path: "/register",
      name: "register",
      component: RegisterView,
      meta: { guestOnly: true },
    },
  ],
});

router.beforeEach((to) => {
  const hasToken = Boolean(localStorage.getItem("auth_token"));

  if (to.meta["requiresAuth"] && !hasToken) {
    return {
      name: "login",
      query: { redirect: to.fullPath },
    };
  }

  if (to.meta["guestOnly"] && hasToken) {
    return { name: "home" };
  }

  return true;
});

export default router;

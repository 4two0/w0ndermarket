// localStorage-Schlüssel des Warenkorbs (client-sicher, ohne Server-Code).
// v2: Zeilen pro (productId, variantId). Der alte Schlüssel "wm-cart" (productId -> Menge)
// wird beim Laden migriert, soweit eindeutig, und danach entfernt.
export const CART_STORAGE_KEY = "wm-cart-v2";
export const LEGACY_CART_STORAGE_KEY = "wm-cart";

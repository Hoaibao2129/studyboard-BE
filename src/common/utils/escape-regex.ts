/** Escape ký tự đặc biệt để chuỗi người dùng nhập được so khớp như chữ thường trong RegExp / `$regex`. */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

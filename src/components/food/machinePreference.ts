export const FOOD_MACHINE_STORAGE_KEY = "hem:food-machine-number";

export function saveFoodMachineNumber(value: string) {
  const number = Number(value);
  if (Number.isInteger(number) && number >= 1 && number <= 40) {
    window.localStorage.setItem(FOOD_MACHINE_STORAGE_KEY, String(number));
  } else {
    window.localStorage.removeItem(FOOD_MACHINE_STORAGE_KEY);
  }
  window.dispatchEvent(new Event("hem:food-machine-number-change"));
}

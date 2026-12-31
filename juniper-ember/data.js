export const items = [
  { id: 'cold', name: 'Ember Iced Latte', price: 219, cat: 'Coffee', img: 'iced', desc: 'Double espresso, chilled milk, house vanilla.', allergens: 'Milk', jain: true, swami: true, mood: 'Refresh', cold: true },
  { id: 'latte', name: 'Juniper Flat White', price: 189, cat: 'Coffee', img: 'latte', desc: 'A velvety double shot with textured milk.', allergens: 'Milk', jain: true, swami: true, mood: 'Focus' },
  { id: 'pizza', name: 'Garden Margherita', price: 369, cat: 'Kitchen', img: 'pizza', desc: 'Hand-stretched sourdough, basil, tomato and mozzarella.', allergens: 'Wheat, milk', jain: false, swami: false, mood: 'Comfort' },
  { id: 'pasta', name: 'Basil Pesto Pasta', price: 329, cat: 'Kitchen', img: 'pasta', desc: 'Silky pasta, fresh basil, Parmesan-style cheese.', allergens: 'Wheat, milk, nuts', jain: false, swami: false, mood: 'Comfort' },
  { id: 'salad', name: 'Greenhouse Bowl', price: 249, cat: 'Kitchen', img: 'salad', desc: 'Seasonal leaves, grains, seeds and citrus dressing.', allergens: 'Seeds', jain: true, swami: true, mood: 'Refresh' },
  { id: 'dessert', name: 'Vanilla Bean Sundae', price: 229, cat: 'Desserts', img: 'dessert', desc: 'Slow-churned ice cream, chocolate and crisp crumble.', allergens: 'Milk, wheat', jain: true, swami: true, mood: 'Indulge' },
  { id: 'jainpizza', name: 'Jain Garden Pizza', price: 389, cat: 'Kitchen', img: 'jain-pizza', desc: 'Tomato, capsicum, basil and cheese; no onion, garlic or root veg.', allergens: 'Wheat, milk', jain: true, swami: true, mood: 'Comfort' },
  { id: 'lemon', name: 'Citrus Cold Brew', price: 199, cat: 'Coffee', img: 'citrus-brew', desc: 'Cold brew over ice with a bright orange citrus note.', allergens: 'None declared', jain: true, swami: true, mood: 'Refresh', cold: true }
];
export const tables = [
  ['T1', 2, 'Window'],
  ['T2', 2, 'Window'],
  ['T3', 4, 'Window'],
  ['T4', 4, 'Garden'],
  ['T5', 4, 'Garden'],
  ['T6', 6, 'Communal'],
  ['T7', 6, 'Communal'],
  ['T8', 8, 'Communal'],
  ['T9', 2, 'Bar']
];
export const options = {
  coffee: { base: 169, name: 'Your Coffee', img: 'custom-coffee', groups: [['Style', ['Hot espresso', 'Iced espresso']], ['Milk', ['Regular milk', 'Oat milk +₹35']], ['Extras', ['Vanilla +₹20', 'Caramel +₹20', 'Extra shot +₹40']]] },
  pizza: { base: 289, name: 'Your Pizza', img: 'custom-pizza', groups: [['Crust', ['Classic sourdough', 'Thin crust']], ['Sauce', ['Tomato basil', 'Jain tomato basil']], ['Toppings', ['Mozzarella +₹40', 'Capsicum +₹25', 'Corn +₹25', 'Olives +₹35']]] }
};
export function customPrice(type, choices) {
  const o = options[type];
  if (!o || !Array.isArray(choices) || choices.length !== 3 || !Array.isArray(choices[2]) || !o.groups[0][1].includes(choices[0]) || !o.groups[1][1].includes(choices[1]) || choices[2].some(x => !o.groups[2][1].includes(x)) || new Set(choices[2]).size !== choices[2].length) return null;
  return o.base + [choices[0], choices[1], ...choices[2]].reduce((n, x) => n + Number(x.match(/₹(\d+)/)?.[1] || 0), 0);
}

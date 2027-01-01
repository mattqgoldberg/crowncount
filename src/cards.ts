export const symbols = ['?', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
export const label = (rank: number) => (rank === 50 ? 'Joker' : symbols[rank] || '?')
export const ranks = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 50, 1, 2]
export const points = (rank: number, wild = 0) => (rank === wild && wild >= 3 && wild <= 13 ? 20 : rank)
export const total = (cards: number[], wild = 0) => cards.reduce((sum, rank) => sum + points(rank, wild), 0)

export const featured = [
    { id: 'toits-sous-la-pluie', videoId: 'TLDflhhdPCg', scene: 'Toits sous la pluie', title: 'Blue in Green', artist: 'Miles Davis', sharedBy: 'Camille', image: '/home/community-1.webp' },
    { id: 'derniere-table', videoId: 'QuMzUXPEPRM', scene: 'Dernière table', title: 'My Funny Valentine', artist: 'Chet Baker', sharedBy: 'Noé', image: '/home/community-2.webp' },
    { id: 'lac-a-laube', videoId: '4XcFzKGgNkc', scene: 'Le lac à l’aube', title: 'Waltz for Debby', artist: 'Bill Evans', sharedBy: 'Lina', image: '/home/community-3.webp' },
    { id: 'train-de-minuit', videoId: '_OTlUQpgrXM', scene: 'Train de minuit', title: 'Peace Piece', artist: 'Bill Evans', sharedBy: 'Sacha', image: '/home/community-4.webp' },
    { id: 'refuge-dhiver', videoId: 'dzSPTVdS_aM', scene: 'Refuge d’hiver', title: 'Alone Together', artist: 'Chet Baker', sharedBy: 'Jade', image: '/home/community-5.webp' },
    { id: 'cote-violette', videoId: 'qGF7873UxTw', scene: 'Côte violette', title: 'Skating in Central Park', artist: 'Bill Evans', sharedBy: 'Lou', image: '/home/community-6.webp' }
];

export type CommunityTrack = (typeof featured)[number];
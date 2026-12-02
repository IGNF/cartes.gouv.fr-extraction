export function useNormalizeString(str : string) {
    if (str)
        return str
          .normalize("NFD")                // décompose les accents
          .replace(/[\u0300-\u036f]/g, "") // supprime les accents
          .toLowerCase()                  // met en minuscule
          .trim();                        // optionnel : enlève espaces inutiles
    else return ""
}

export function formatCreationDate(dateString: string): string {
    const date = new Date(dateString)
    if (Number.isNaN(date.getTime())) return dateString 

    return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC'
    }).format(date)
}
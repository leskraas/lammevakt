const KEY = 'pictureShape'

/** The farm's camera has one shape, so the next picture's place gets that of the last one shown, and nothing moves when it comes. */
export function keepShape({ naturalWidth, naturalHeight }: HTMLImageElement) {
  const shape = `${naturalWidth / naturalHeight}`
  document.documentElement.style.setProperty('--ratio', shape)
  try {
    localStorage.setItem(KEY, shape)
  } catch {} // a phone that stores nothing: the shape is kept until the app is closed
}

/** Runs before the page is drawn, also when it is opened anew. */
export const KEPT_SHAPE = `try{const shape=localStorage.getItem('${KEY}');if(shape>0)document.documentElement.style.setProperty('--ratio',shape)}catch{}`

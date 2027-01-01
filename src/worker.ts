import { detect } from './detect'

self.onmessage = ({ data }) => {
  try {
    self.postMessage(detect(data.frame, data.live))
  } catch {
    self.postMessage(null)
  }
}

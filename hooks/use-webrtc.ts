"use client"

import { useState, useCallback, useRef } from "react"

export interface Peer {
  id: string
  connection: RTCPeerConnection
  dataChannel?: RTCDataChannel
  status: "connecting" | "connected" | "disconnected"
}

export interface FileTransfer {
  id: string
  fileName: string
  fileSize: number
  fileType: string
  peerId: string
  direction: "sending" | "receiving"
  status: "pending" | "transferring" | "completed" | "failed"
  progress: number
  chunks: ArrayBuffer[]
  totalChunks: number
  receivedChunks: number
}

const CHUNK_SIZE = 16384 // 16KB chunks for WebRTC data channel

const generateRoomCode = (): string => {
  const adjectives = ["quick", "bright", "happy", "swift", "smart", "cool", "fast", "bold", "calm", "wise"]
  const animals = ["tiger", "eagle", "wolf", "bear", "fox", "hawk", "lion", "shark", "deer", "owl"]
  const numbers = Math.floor(Math.random() * 100)
    .toString()
    .padStart(2, "0")

  const adjective = adjectives[Math.floor(Math.random() * adjectives.length)]
  const animal = animals[Math.floor(Math.random() * animals.length)]

  return `${adjective}-${animal}-${numbers}`.toUpperCase()
}

const encodeForQR = (data: unknown): string => {
  try {
    const json = JSON.stringify(data)
    if (typeof window !== "undefined" && typeof btoa === "function") {
      return btoa(json)
    }
    return json
  } catch (error) {
    console.error("Failed to encode for QR:", error)
    return ""
  }
}

const tryParseConnectionData = (input: string): any | null => {
  try {
    return JSON.parse(input)
  } catch (_) {
    try {
      if (typeof window !== "undefined" && typeof atob === "function") {
        const decoded = atob(input)
        return JSON.parse(decoded)
      }
    } catch (_) {
      return null
    }
  }
  return null
}

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  let binary = ""
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return typeof btoa === "function" ? btoa(binary) : ""
}

const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
  const binary = typeof atob === "function" ? atob(base64) : ""
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

export function useWebRTC() {
  const [peers, setPeers] = useState<Map<string, Peer>>(new Map())
  const [localId] = useState(() => Math.random().toString(36).substr(2, 9))
  const [isHost, setIsHost] = useState(false)
  const [fileTransfers, setFileTransfers] = useState<Map<string, FileTransfer>>(new Map())
  const [roomCode, setRoomCode] = useState<string>("")
  const [connectionData, setConnectionData] = useState<string>("")
  const transferCallbacks = useRef<Map<string, (transfer: FileTransfer) => void>>(new Map())

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
      ],
    })

    pc.onconnectionstatechange = () => {
      console.log("Connection state:", pc.connectionState)
    }

    pc.oniceconnectionstatechange = () => {
      console.log("ICE connection state:", pc.iceConnectionState)
    }

    return pc
  }, [])

  const setupDataChannelHandlers = useCallback((dataChannel: RTCDataChannel, peerId: string) => {
    dataChannel.onopen = () => {
      console.log("Data channel opened for peer:", peerId)
    }

    dataChannel.onclose = () => {
      console.log("Data channel closed for peer:", peerId)
    }

    dataChannel.onerror = (error) => {
      console.error("Data channel error for peer:", peerId, error)
    }

    dataChannel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        if (data.type === "file-metadata") {
          const transferId = data.transferId
          const newTransfer: FileTransfer = {
            id: transferId,
            fileName: data.fileName,
            fileSize: data.fileSize,
            fileType: data.fileType,
            peerId,
            direction: "receiving",
            status: "pending",
            progress: 0,
            chunks: new Array(data.totalChunks),
            totalChunks: data.totalChunks,
            receivedChunks: 0,
          }

          setFileTransfers((prev) => new Map(prev).set(transferId, newTransfer))

          // Auto-accept file transfer
          dataChannel.send(
            JSON.stringify({
              type: "file-accept",
              transferId,
            }),
          )

          setFileTransfers((prev) => {
            const updated = new Map(prev)
            const transfer = updated.get(transferId)
            if (transfer) {
              transfer.status = "transferring"
              updated.set(transferId, transfer)
            }
            return updated
          })
        }

        if (data.type === "file-accept") {
          const transferId = data.transferId
          setFileTransfers((prev) => {
            const updated = new Map(prev)
            const transfer = updated.get(transferId)
            if (transfer) {
              transfer.status = "transferring"
              updated.set(transferId, transfer)
            }
            return updated
          })
        }

        if (data.type === "file-chunk") {
          const { transferId, chunkIndex, data: encoded } = data
          const chunkData = base64ToArrayBuffer(encoded)

          setFileTransfers((prev) => {
            const updated = new Map(prev)
            const transfer = updated.get(transferId)
            if (transfer && transfer.direction === "receiving") {
              transfer.chunks[chunkIndex] = chunkData
              transfer.receivedChunks++
              transfer.progress = (transfer.receivedChunks / transfer.totalChunks) * 100

              if (transfer.receivedChunks === transfer.totalChunks) {
                transfer.status = "completed"

                // Reconstruct the file
                const completeFile = new Blob(transfer.chunks, { type: transfer.fileType })

                // Trigger download
                const url = URL.createObjectURL(completeFile)
                const a = document.createElement("a")
                a.href = url
                a.download = transfer.fileName
                document.body.appendChild(a)
                a.click()
                document.body.removeChild(a)
                URL.revokeObjectURL(url)
              }

              updated.set(transferId, transfer)
            }
            return updated
          })
        }
      } catch (error) {
        console.log("Received non-JSON data:", error)
      }
    }
  }, [])

  const createOffer = useCallback(async () => {
    const peerId = Math.random().toString(36).substr(2, 9)
    const pc = createPeerConnection()

    // Create data channel for file transfer
    const dataChannel = pc.createDataChannel("fileTransfer", {
      ordered: true,
    })

    setupDataChannelHandlers(dataChannel, peerId)

    const peer: Peer = {
      id: peerId,
      connection: pc,
      dataChannel,
      status: "connecting",
    }

    pc.oniceconnectionstatechange = () => {
      setPeers((prev) => {
        const newPeers = new Map(prev)
        const existingPeer = newPeers.get(peerId)
        if (existingPeer) {
          existingPeer.status = pc.iceConnectionState === "connected" ? "connected" : "connecting"
          newPeers.set(peerId, existingPeer)
        }
        return newPeers
      })
    }

    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)

    await new Promise<void>((resolve) => {
      if (pc.iceGatheringState === "complete") {
        resolve()
      } else {
        pc.addEventListener("icegatheringstatechange", () => {
          if (pc.iceGatheringState === "complete") {
            resolve()
          }
        })
      }
    })

    setPeers((prev) => new Map(prev).set(peerId, peer))
    setIsHost(true)

    const offerData = {
      peerId,
      offer: pc.localDescription?.sdp,
      type: "offer",
    }

    const readableRoomCode = generateRoomCode()
    const qrData = encodeForQR(offerData)

    setRoomCode(readableRoomCode)
    setConnectionData(qrData)

    return {
      peerId,
      offer: pc.localDescription?.sdp,
      roomCode: readableRoomCode,
      connectionData: qrData,
      type: "offer",
      offerData,
    }
  }, [createPeerConnection, setupDataChannelHandlers])

  const handleAnswer = useCallback(
    async (answerData: { peerId: string; answer: string; type: string }) => {
      const peer = peers.get(answerData.peerId)
      if (!peer) {
        console.error("Peer not found:", answerData.peerId)
        return
      }

      const answer = new RTCSessionDescription({
        type: "answer",
        sdp: answerData.answer,
      })

      await peer.connection.setRemoteDescription(answer)
      console.log("Answer set successfully for peer:", answerData.peerId)
    },
    [peers],
  )

  const createAnswer = useCallback(
    async (offerData: { offer: string; peerId?: string }) => {
      const peerId = offerData.peerId || Math.random().toString(36).substr(2, 9)
      const pc = createPeerConnection()

      const peer: Peer = {
        id: peerId,
        connection: pc,
        status: "connecting",
      }

      pc.ondatachannel = (event) => {
        const dataChannel = event.channel
        setupDataChannelHandlers(dataChannel, peerId)
        peer.dataChannel = dataChannel
        setPeers((prev) => new Map(prev).set(peerId, { ...peer, dataChannel }))
      }

      pc.oniceconnectionstatechange = () => {
        setPeers((prev) => {
          const newPeers = new Map(prev)
          const existingPeer = newPeers.get(peerId)
          if (existingPeer) {
            existingPeer.status = pc.iceConnectionState === "connected" ? "connected" : "connecting"
            newPeers.set(peerId, existingPeer)
          }
          return newPeers
        })
      }

      const offer = new RTCSessionDescription({
        type: "offer",
        sdp: offerData.offer,
      })

      await pc.setRemoteDescription(offer)
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)

      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === "complete") {
          resolve()
        } else {
          pc.addEventListener("icegatheringstatechange", () => {
            if (pc.iceGatheringState === "complete") {
              resolve()
            }
          })
        }
      })

      setPeers((prev) => new Map(prev).set(peerId, peer))

      return {
        peerId,
        answer: pc.localDescription?.sdp,
        type: "answer",
      }
    },
    [createPeerConnection, setupDataChannelHandlers],
  )

  const joinRoom = useCallback(
    async (input: string) => {
      console.log("Attempting to join room with input:", input.substring(0, 20) + "...")

      const offerData = tryParseConnectionData(input)
      if (!offerData || !offerData.offer) {
        throw new Error("Invalid connection data. Paste the full connection data or the QR code string.")
      }

      console.log("Successfully parsed connection data, creating answer...")
      const answer = await createAnswer(offerData)
      console.log("Answer created successfully")
      return answer
    },
    [createAnswer],
  )

  const sendData = useCallback(
    (peerId: string, data: ArrayBuffer | string) => {
      const peer = peers.get(peerId)
      if (peer?.dataChannel && peer.dataChannel.readyState === "open") {
        peer.dataChannel.send(data)
        return true
      }
      return false
    },
    [peers],
  )

  const sendFile = useCallback(
    async (peerId: string, file: File) => {
      const peer = peers.get(peerId)
      if (!peer?.dataChannel || peer.dataChannel.readyState !== "open") {
        throw new Error("Peer not connected")
      }

      const transferId = Math.random().toString(36).substr(2, 9)
      const totalChunks = Math.ceil(file.size / CHUNK_SIZE)

      const transfer: FileTransfer = {
        id: transferId,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        peerId,
        direction: "sending",
        status: "pending",
        progress: 0,
        chunks: [],
        totalChunks,
        receivedChunks: 0,
      }

      setFileTransfers((prev) => new Map(prev).set(transferId, transfer))

      peer.dataChannel.send(
        JSON.stringify({
          type: "file-metadata",
          transferId,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type,
          totalChunks,
        }),
      )

      const sendChunks = async () => {
        const reader = new FileReader()
        let chunkIndex = 0

        const sendNextChunk = () => {
          const start = chunkIndex * CHUNK_SIZE
          const end = Math.min(start + CHUNK_SIZE, file.size)
          const chunk = file.slice(start, end)

          reader.onload = (e) => {
            if (e.target?.result && peer.dataChannel?.readyState === "open") {
              const arrayBuffer = e.target.result as ArrayBuffer

              peer.dataChannel.send(
                JSON.stringify({
                  type: "file-chunk",
                  transferId,
                  chunkIndex,
                  data: arrayBufferToBase64(arrayBuffer),
                }),
              )

              chunkIndex++
              const progress = (chunkIndex / totalChunks) * 100

              setFileTransfers((prev) => {
                const updated = new Map(prev)
                const currentTransfer = updated.get(transferId)
                if (currentTransfer) {
                  currentTransfer.progress = progress
                  if (chunkIndex >= totalChunks) {
                    currentTransfer.status = "completed"
                  }
                  updated.set(transferId, currentTransfer)
                }
                return updated
              })

              if (chunkIndex < totalChunks) {
                setTimeout(sendNextChunk, 10)
              }
            }
          }

          reader.readAsArrayBuffer(chunk)
        }

        sendNextChunk()
      }

      setTimeout(sendChunks, 100)
      return transferId
    },
    [peers],
  )

  const cancelTransfer = useCallback((transferId: string) => {
    setFileTransfers((prev) => {
      const updated = new Map(prev)
      const transfer = updated.get(transferId)
      if (transfer && transfer.status === "transferring") {
        transfer.status = "failed"
        updated.set(transferId, transfer)
      }
      return updated
    })
  }, [])

  const disconnectPeer = useCallback(
    (peerId: string) => {
      const peer = peers.get(peerId)
      if (peer) {
        peer.connection.close()
        setPeers((prev) => {
          const newPeers = new Map(prev)
          newPeers.delete(peerId)
          return newPeers
        })
      }
    },
    [peers],
  )

  return {
    peers: Array.from(peers.values()),
    localId,
    isHost,
    roomCode,
    connectionData,
    createOffer,
    createAnswer,
    handleAnswer,
    joinRoom,
    sendData,
    sendFile,
    cancelTransfer,
    disconnectPeer,
    // Convert fileTransfers Map to array for component compatibility
    fileTransfers: Array.from(fileTransfers.values()),
  }
}

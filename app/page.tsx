"use client"

import React from "react"
import { useWebRTC } from "@/hooks/use-webrtc"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Upload, File, X, Copy, Users, QrCode } from "@/components/icons"
import { useToast } from "@/components/ui/toast"
import { FileIcon } from "@/components/file-icon"
import { formatFileSize } from "@/utils/file-utils"
import { QRCode } from "@/components/qr-code"

import type { Peer, FileTransfer as FileTransferType } from "@/hooks/use-webrtc"

export default function P2PFileSharing() {
  const { toast } = useToast()
  const {
    peers,
    localId,
    isHost,
    roomCode,
    connectionData, // Get connection data for QR codes
    createOffer,
    createAnswer,
    handleAnswer,
    joinRoom,
    sendFile,
    fileTransfers,
    cancelTransfer,
  } = useWebRTC()

  const [selectedFiles, setSelectedFiles] = React.useState<Array<{ id: string; file: File }>>([])
  const [manualConnectionData, setManualConnectionData] = React.useState("")
  const [joinCode, setJoinCode] = React.useState("")
  const [showConnection, setShowConnection] = React.useState(false)
  const [showQR, setShowQR] = React.useState(false) // Add QR code display state

  const activeTransfers = fileTransfers.filter((t: FileTransferType) => t.status === "transferring")
  const completedTransfers = fileTransfers.filter((t: FileTransferType) => t.status === "completed")
  const failedTransfers = fileTransfers.filter((t: FileTransferType) => t.status === "failed")

  const handleCreateRoom = async () => {
    try {
      const { offer, roomCode: newRoomCode, connectionData: newConnectionData } = await createOffer()
      setManualConnectionData(newConnectionData)
      setShowConnection(true)
      setShowQR(true) // Show QR code when room is created
      toast({
        title: "Room Created",
        description: `Room: ${newRoomCode} - Share via QR code!`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create room",
        variant: "destructive",
      })
    }
  }

  const handleJoinRoom = async () => {
    try {
      let answerData

      answerData = await joinRoom(joinCode)
      setManualConnectionData(JSON.stringify(answerData, null, 2))
      setShowConnection(true)
      toast({
        title: "Joined Room",
        description: "Send the answer back to complete connection",
      })
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to join room. Please scan QR code or paste full connection data.",
        variant: "destructive",
      })
    }
  }

  const handleCompleteConnection = async () => {
    try {
      const answerData = JSON.parse(manualConnectionData)
      await handleAnswer(answerData)
      toast({
        title: "Connected",
        description: "Successfully connected to peer",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to complete connection",
        variant: "destructive",
      })
    }
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    toast({
      title: "Copied",
      description: "Connection data copied to clipboard",
    })
  }

  const handleShareFiles = async () => {
    if (selectedFiles.length === 0 || peers.length === 0) return

    try {
      for (const peer of peers) {
        if (peer.status === "connected") {
          for (const selectedFile of selectedFiles) {
            await sendFile(peer.id, selectedFile.file)
          }
        }
      }

      toast({
        title: "Files Sent",
        description: `Started sharing ${selectedFiles.length} file(s)`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to send files",
        variant: "destructive",
      })
    }
  }

  const removeFile = (fileId: string) => {
    setSelectedFiles(selectedFiles.filter((file) => file.id !== fileId))
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center py-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">P2P File Sharing</h1>
          <p className="text-gray-600">Share files directly between browsers with no central server</p>
        </div>

        {/* Connection Setup */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Connection Setup
            </CardTitle>
            <CardDescription>Create or join a room to start sharing files</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button onClick={handleCreateRoom} className="flex-1">
                Create Room
              </Button>
              <div className="flex-1 flex gap-2">
                <input
                  type="text"
                  placeholder="Scan QR code or paste full connection data"
                  value={joinCode}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setJoinCode(e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm"
                />
                <Button onClick={handleJoinRoom} variant="outline">
                  Join Room
                </Button>
              </div>
            </div>

            {roomCode && (
              <div className="space-y-4 p-4 bg-blue-50 rounded-lg">
                <div className="text-center">
                  <h3 className="font-bold text-lg text-blue-900 mb-1">Room Created!</h3>
                  <p className="text-2xl font-mono font-bold text-blue-700 mb-2">{roomCode}</p>
                  <p className="text-sm text-blue-600">Share this room code or scan the QR code below</p>
                </div>

                {showQR && connectionData && (
                  <div className="flex flex-col items-center space-y-3">
                    <QRCode value={connectionData} size={200} />
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setShowQR(!showQR)}>
                        <QrCode className="h-4 w-4 mr-1" />
                        {showQR ? "Hide" : "Show"} QR Code
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyToClipboard(connectionData)}>
                        <Copy className="h-4 w-4 mr-1" />
                        Copy Data
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {showConnection && (
              <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium text-sm">Manual Connection Data</h4>
                  <Button size="sm" variant="outline" onClick={() => copyToClipboard(manualConnectionData)}>
                    <Copy className="h-4 w-4 mr-1" />
                    Copy
                  </Button>
                </div>
                <textarea
                  value={manualConnectionData}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setManualConnectionData(e.target.value)}
                  className="w-full h-32 p-2 text-xs font-mono border border-gray-300 rounded"
                  placeholder="Connection data will appear here..."
                />
                {!isHost && (
                  <Button onClick={handleCompleteConnection} size="sm">
                    Complete Connection
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* File Selection */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              File Selection
            </CardTitle>
            <CardDescription>Choose files to share with connected peers</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              type="file"
              multiple
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                const files = Array.from(e.target.files || [])
                const newFiles = files.map((file) => ({
                  id: Date.now() + Math.random().toString(),
                  file,
                }))
                setSelectedFiles([...selectedFiles, ...newFiles])
              }}
              className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700"
            />

            {selectedFiles.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Selected Files ({selectedFiles.length})</h4>
                <div className="max-h-48 overflow-y-auto space-y-2">
                  {selectedFiles.map((selectedFile) => (
                    <div
                      key={selectedFile.id}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <FileIcon fileType={selectedFile.file.type} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{selectedFile.file.name}</p>
                          <p className="text-xs text-gray-500">
                            {formatFileSize(selectedFile.file.size)} • {selectedFile.file.type || "Unknown type"}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => removeFile(selectedFile.id)}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setSelectedFiles([])}>
                    Clear All
                  </Button>
                  <Button
                    size="sm"
                    disabled={peers.filter((p) => p.status === "connected").length === 0}
                    className="bg-green-600 hover:bg-green-700"
                    onClick={handleShareFiles}
                  >
                    Share Files ({selectedFiles.length})
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* File Transfers */}
        {fileTransfers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <File className="h-5 w-5" />
                Transfer Management
              </CardTitle>
              <CardDescription>
                Active: {activeTransfers.length} • Completed: {completedTransfers.length} • Failed:{" "}
                {failedTransfers.length}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Active Transfers */}
              {activeTransfers.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-medium text-sm text-blue-600">Active Transfers</h4>
                      {activeTransfers.map((transfer: FileTransferType) => (
                    <div key={transfer.id} className="border rounded-lg p-3 bg-blue-50">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <FileIcon fileType={transfer.fileType} />
                          <div>
                            <p className="text-sm font-medium">{transfer.fileName}</p>
                            <p className="text-xs text-gray-500">
                              {formatFileSize(transfer.fileSize)} • {transfer.direction}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                            {Math.round(transfer.progress)}%
                          </Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => cancelTransfer(transfer.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                          style={{ width: `${transfer.progress}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Completed Transfers */}
              {completedTransfers.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-medium text-sm text-green-600">Completed</h4>
                  {completedTransfers.map((transfer: FileTransferType) => (
                    <div key={transfer.id} className="border rounded-lg p-3 bg-green-50">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileIcon fileType={transfer.fileType} />
                          <div>
                            <p className="text-sm font-medium">{transfer.fileName}</p>
                            <p className="text-xs text-gray-500">
                              {formatFileSize(transfer.fileSize)} • {transfer.direction}
                            </p>
                          </div>
                        </div>
                        <Badge className="bg-green-100 text-green-700">Completed</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Connection Status */}
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <div
                  className={`w-2 h-2 rounded-full ${peers.some((p) => p.status === "connected") ? "bg-green-500" : "bg-gray-400"}`}
                />
                <p className="text-sm font-medium">
                  {peers.some((p) => p.status === "connected") ? "Connected to peers" : "No active connections"}
                </p>
              </div>
              <p className="text-xs text-gray-500">
                {peers.length > 0
                  ? `${peers.filter((p) => p.status === "connected").length} of ${peers.length} peers connected`
                  : "Create or join a room to start sharing files"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

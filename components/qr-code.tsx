"use client"

import { useEffect, useRef } from "react"

interface QRCodeProps {
  value: string
  size?: number
  className?: string
}

export function QRCode({ value, size = 200, className = "" }: QRCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!canvasRef.current || !value) return

    // Simple QR code generation using a basic pattern
    // In a real app, you'd use a proper QR code library
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    canvas.width = size
    canvas.height = size

    // Clear canvas
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, size, size)

    // Create a simple pattern representing the data
    const gridSize = 25
    const cellSize = size / gridSize

    // Generate a deterministic pattern based on the value
    const hash = value.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0)

    ctx.fillStyle = "#000000"

    // Draw border
    for (let i = 0; i < gridSize; i++) {
      ctx.fillRect(0, i * cellSize, cellSize, cellSize) // Left border
      ctx.fillRect((gridSize - 1) * cellSize, i * cellSize, cellSize, cellSize) // Right border
      ctx.fillRect(i * cellSize, 0, cellSize, cellSize) // Top border
      ctx.fillRect(i * cellSize, (gridSize - 1) * cellSize, cellSize, cellSize) // Bottom border
    }

    // Draw corner squares
    const cornerSize = 7
    for (const corner of [
      [1, 1],
      [1, gridSize - cornerSize - 1],
      [gridSize - cornerSize - 1, 1],
    ]) {
      const [startX, startY] = corner
      // Outer square
      for (let i = 0; i < cornerSize; i++) {
        for (let j = 0; j < cornerSize; j++) {
          if (i === 0 || i === cornerSize - 1 || j === 0 || j === cornerSize - 1) {
            ctx.fillRect((startX + i) * cellSize, (startY + j) * cellSize, cellSize, cellSize)
          }
        }
      }
      // Inner square
      for (let i = 2; i < cornerSize - 2; i++) {
        for (let j = 2; j < cornerSize - 2; j++) {
          ctx.fillRect((startX + i) * cellSize, (startY + j) * cellSize, cellSize, cellSize)
        }
      }
    }

    // Fill data pattern based on hash
    for (let i = 2; i < gridSize - 2; i++) {
      for (let j = 2; j < gridSize - 2; j++) {
        // Skip corner areas
        if ((i < 9 && j < 9) || (i < 9 && j > gridSize - 10) || (i > gridSize - 10 && j < 9)) continue

        const cellHash = (hash + i * j + i + j) % 100
        if (cellHash > 50) {
          ctx.fillRect(i * cellSize, j * cellSize, cellSize, cellSize)
        }
      }
    }
  }, [value, size])

  return (
    <canvas
      ref={canvasRef}
      className={`border border-gray-200 rounded ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

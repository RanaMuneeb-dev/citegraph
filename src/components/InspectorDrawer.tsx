import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  GitBranch,
  Link2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ClaimNode, GraphEdge, GraphNode, SelectedItem } from '../types/graph';

interface InspectorDrawerProps {
  selectedItem: SelectedItem;
  allNodes: GraphNode[];
  allEdges: GraphEdge[];
  onClose: () => void;
  onSelectNode: (node: GraphNode) => void;
  onDeleteDocument: (docId: string) => void;
  onFocusNeighborhood: (nodeId: string) => void;
  onAskAgentAboutNode: (node: GraphNode) => void;
  onAddClaim: (params: {
    documentId: string;
    title: string;
    statement: string;
    verbatimQuote: string;
    pageNumber: number;
    polarity: 'positive' | 'negative' | 'comparative';
  }) => Promise<void>;
  onCreateClaimLink: (params: {
    sourceClaimId: string;
    targetClaimId: string;
    type: 'SUPPORTS' | 'CONTRADICTS';
    rationale: string;
  }) => Promise<void>;
}

function getLabelStyle(label: GraphNode['label']): string {
  if (label === 'Document') return 'bg-[#FAFAFA] text-[#09090B]';
  if (label === 'Claim') return 'bg-[#2563EB] text-white';
  if (label === 'Concept') return 'bg-[#D97706] text-white';
  return 'bg-[#3F3F46] text-[#FAFAFA]';
}

function getEdgeStyle(type: GraphEdge['type']): string {
  if (type === 'SUPPORTS') return 'border-[#22C55E]/35 text-[#86EFAC] bg-[#22C55E]/10';
  if (type === 'CONTRADICTS') return 'border-[#EF4444]/35 text-[#FCA5A5] bg-[#EF4444]/10';
  return 'border-white/[0.1] text-[#A1A1AA] bg-white/[0.04]';
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  selectedItem,
  allNodes,
  allEdges,
  onClose,
  onSelectNode,
  onDeleteDocument,
  onFocusNeighborhood,
  onAskAgentAboutNode,
  onAddClaim,
  onCreateClaimLink,
}) => {
  const [copiedQuote, setCopiedQuote] = useState(false);

  // Add Claim form state (on Document)
  const [showAddClaim, setShowAddClaim] = useState(false);
  const [claimTitle, setClaimTitle] = useState('');
  const [claimQuote, setClaimQuote] = useState('');
  const [claimPage, setClaimPage] = useState(1);
  const [savingClaim, setSavingClaim] = useState(false);

  // Link Claim form state (on Claim)
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [targetClaimId, setTargetClaimId] = useState('');
  const [linkType, setLinkType] = useState<'CONTRADICTS' | 'SUPPORTS'>('CONTRADICTS');
  const [linkRationale, setLinkRationale] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  if (!selectedItem) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="text-[12.5px] font-medium text-[#E4E4E7] mb-1">
          No Node or Edge Selected
        </div>
        <p className="text-[11.5px] text-[#71717A] max-w-[240px] leading-relaxed">
          Click or right-click any Paper card, Claim node, or dashed red CONTRADICTS arrow on the graph to inspect, focus, or link nodes live.
        </p>
      </div>
    );
  }

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuote(true);
      window.setTimeout(() => setCopiedQuote(false), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));

  if (selectedItem.kind === 'edge') {
    const { edge, sourceNode, targetNode } = selectedItem;
    const src = sourceNode ?? nodeMap.get(edge.source);
    const dst = targetNode ?? nodeMap.get(edge.target);

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between bg-[#161922]/60">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${getEdgeStyle(
                edge.type
              )}`}
            >
              {edge.type}
            </span>
            <span className="font-mono text-[10.5px] text-[#71717A] truncate">{edge.id}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.06] cursor-pointer"
            aria-label="Clear selection"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[13px]">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A] mb-2">
              Connected Claims
            </div>
            <div className="space-y-2">
              {src && (
                <button
                  type="button"
                  onClick={() => onSelectNode(src)}
                  className="w-full text-left rounded-md border border-white/[0.08] bg-[#09090B] hover:border-[#3B82F6] p-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`font-mono text-[9.5px] font-semibold px-1.5 py-0.5 rounded ${getLabelStyle(src.label)}`}>
                      {src.label}
                    </span>
                    <ExternalLink className="h-3 w-3 text-[#71717A]" strokeWidth={1.5} />
                  </div>
                  <div className="text-[12px] font-medium text-[#FAFAFA] leading-snug">
                    {src.title}
                  </div>
                </button>
              )}

              <div className="flex items-center justify-center text-[#71717A] py-0.5">
                <ArrowRight className="h-3.5 w-3.5 rotate-90" strokeWidth={1.5} />
              </div>

              {dst && (
                <button
                  type="button"
                  onClick={() => onSelectNode(dst)}
                  className="w-full text-left rounded-md border border-white/[0.08] bg-[#09090B] hover:border-[#3B82F6] p-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`font-mono text-[9.5px] font-semibold px-1.5 py-0.5 rounded ${getLabelStyle(dst.label)}`}>
                      {dst.label}
                    </span>
                    <ExternalLink className="h-3 w-3 text-[#71717A]" strokeWidth={1.5} />
                  </div>
                  <div className="text-[12px] font-medium text-[#FAFAFA] leading-snug">
                    {dst.title}
                  </div>
                </button>
              )}
            </div>
          </div>

          {edge.rationale && (
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A] mb-1.5">
                Evidence Rationale
              </div>
              <p className="rounded-md border border-white/[0.08] bg-[#09090B] p-3 text-[12px] leading-relaxed text-[#E4E4E7]">
                {edge.rationale}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { node } = selectedItem;
  const connectedEdges = allEdges.filter(
    (e) => e.source === node.id || e.target === node.id
  );
  const otherClaims = allNodes.filter(
    (n): n is ClaimNode => n.label === 'Claim' && n.id !== node.id
  );

  const parentDoc =
    node.label === 'Claim' || node.label === 'Chunk'
      ? nodeMap.get(node.documentId)
      : undefined;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#161922]/60">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`font-mono text-[9.5px] font-semibold px-1.5 py-0.5 rounded ${getLabelStyle(node.label)}`}>
            {node.label}
          </span>
          <span className="font-mono text-[10.5px] text-[#71717A] truncate">{node.id}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.06] shrink-0 cursor-pointer"
          aria-label="Clear selection"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <h3 className="text-[13.5px] font-semibold text-[#FAFAFA] leading-snug">
            {node.title}
          </h3>
          {node.label === 'Document' && (
            <div className="mt-1.5 font-mono text-[10.5px] text-[#A1A1AA]">
              {node.authors} · {node.year} · {node.venue} ({node.pageCount} pp.)
            </div>
          )}
          {node.label === 'Chunk' && (
            <div className="mt-1.5 font-mono text-[10.5px] text-[#A1A1AA]">
              Page {node.pageNumber} · {node.section}
            </div>
          )}
          {node.label === 'Claim' && (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10.5px] text-[#A1A1AA]">
                <span>Page {node.pageNumber}</span>
                <span>Confidence {(node.confidence * 100).toFixed(0)}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-[#3B82F6] rounded-full"
                  style={{ width: `${Math.round(node.confidence * 100)}%` }}
                />
              </div>
            </div>
          )}
          {node.label === 'Concept' && (
            <div className="mt-1.5 font-mono text-[10.5px] text-[#FCD34D]">{node.domain}</div>
          )}
        </div>

        {/* Quick Interactive Actions */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onFocusNeighborhood(node.id)}
            className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#161922] hover:border-[#3B82F6] px-2.5 py-1 text-[11px] font-medium text-[#FAFAFA] cursor-pointer"
          >
            <GitBranch className="h-3 w-3 text-[#60A5FA]" strokeWidth={1.5} />
            <span>1-Hop Focus</span>
          </button>

          <button
            type="button"
            onClick={() => onAskAgentAboutNode(node)}
            className="inline-flex items-center gap-1 rounded-md border border-[#3B82F6]/30 bg-[#2563EB]/15 hover:bg-[#2563EB]/25 px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] cursor-pointer"
          >
            <Sparkles className="h-3 w-3" strokeWidth={1.5} />
            <span>Ask Agent</span>
          </button>

          {node.label === 'Document' && (
            <button
              type="button"
              onClick={() => setShowAddClaim((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#161922] hover:border-[#3B82F6] px-2.5 py-1 text-[11px] font-medium text-[#FAFAFA] cursor-pointer"
            >
              <Plus className="h-3 w-3 text-[#60A5FA]" strokeWidth={1.5} />
              <span>Add Claim</span>
            </button>
          )}

          {node.label === 'Claim' && (
            <button
              type="button"
              onClick={() => {
                setShowLinkForm((v) => !v);
                if (!targetClaimId && otherClaims[0]) setTargetClaimId(otherClaims[0].id);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 px-2.5 py-1 text-[11px] font-medium text-[#FCA5A5] cursor-pointer"
            >
              <Link2 className="h-3 w-3" strokeWidth={1.5} />
              <span>Link Claim</span>
            </button>
          )}
        </div>

        {/* Inline Add Claim Form */}
        {node.label === 'Document' && showAddClaim && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!claimTitle.trim() || savingClaim) return;
              setSavingClaim(true);
              try {
                await onAddClaim({
                  documentId: node.id,
                  title: claimTitle,
                  statement: claimTitle,
                  verbatimQuote: claimQuote || claimTitle,
                  pageNumber: claimPage,
                  polarity: 'positive',
                });
                setClaimTitle('');
                setClaimQuote('');
                setShowAddClaim(false);
              } finally {
                setSavingClaim(false);
              }
            }}
            className="rounded-md border border-[#3B82F6]/30 bg-[#09090B] p-3 space-y-2.5"
          >
            <div className="text-[11px] font-semibold text-[#FAFAFA]">
              Add Claim to Relate Graph
            </div>
            <input
              type="text"
              value={claimTitle}
              onChange={(e) => setClaimTitle(e.target.value)}
              placeholder="Claim title / statement..."
              required
              className="w-full rounded border border-white/[0.1] bg-[#161922] px-2.5 py-1.5 text-[11.5px] text-[#FAFAFA] focus:border-[#3B82F6] focus:outline-none"
            />
            <textarea
              value={claimQuote}
              onChange={(e) => setClaimQuote(e.target.value)}
              placeholder="Verbatim quote (optional)..."
              rows={2}
              className="w-full rounded border border-white/[0.1] bg-[#161922] px-2.5 py-1.5 text-[11.5px] text-[#FAFAFA] focus:border-[#3B82F6] focus:outline-none resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="font-mono text-[10.5px] text-[#A1A1AA] flex items-center gap-1.5">
                <span>Page</span>
                <input
                  type="number"
                  min={1}
                  max={node.pageCount || 99}
                  value={claimPage}
                  onChange={(e) => setClaimPage(Math.max(1, Number(e.target.value) || 1))}
                  className="w-14 rounded border border-white/[0.1] bg-[#161922] px-2 py-0.5 text-[#FAFAFA]"
                />
              </label>
              <button
                type="submit"
                disabled={savingClaim || !claimTitle.trim()}
                className="rounded bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#09090B] disabled:opacity-40 cursor-pointer"
              >
                {savingClaim ? 'Adding...' : 'Insert Claim'}
              </button>
            </div>
          </form>
        )}

        {/* Inline Link Claim Form */}
        {node.label === 'Claim' && showLinkForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!targetClaimId || savingLink) return;
              setSavingLink(true);
              try {
                await onCreateClaimLink({
                  sourceClaimId: node.id,
                  targetClaimId,
                  type: linkType,
                  rationale: linkRationale,
                });
                setLinkRationale('');
                setShowLinkForm(false);
              } finally {
                setSavingLink(false);
              }
            }}
            className="rounded-md border border-[#EF4444]/30 bg-[#09090B] p-3 space-y-2.5"
          >
            <div className="text-[11px] font-semibold text-[#FAFAFA]">
              Link Claim in Relate Graph
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setLinkType('CONTRADICTS')}
                className={`py-1 rounded font-mono text-[10px] font-semibold border cursor-pointer ${
                  linkType === 'CONTRADICTS'
                    ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#FCA5A5]'
                    : 'border-white/[0.08] text-[#A1A1AA]'
                }`}
              >
                CONTRADICTS
              </button>
              <button
                type="button"
                onClick={() => setLinkType('SUPPORTS')}
                className={`py-1 rounded font-mono text-[10px] font-semibold border cursor-pointer ${
                  linkType === 'SUPPORTS'
                    ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#86EFAC]'
                    : 'border-white/[0.08] text-[#A1A1AA]'
                }`}
              >
                SUPPORTS
              </button>
            </div>
            <select
              value={targetClaimId}
              onChange={(e) => setTargetClaimId(e.target.value)}
              className="w-full rounded border border-white/[0.1] bg-[#161922] px-2 py-1.5 text-[11.5px] text-[#FAFAFA] focus:border-[#3B82F6] focus:outline-none"
            >
              {otherClaims.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title.slice(0, 56)}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={linkRationale}
              onChange={(e) => setLinkRationale(e.target.value)}
              placeholder="Rationale (optional)..."
              className="w-full rounded border border-white/[0.1] bg-[#161922] px-2.5 py-1.5 text-[11.5px] text-[#FAFAFA] focus:border-[#3B82F6] focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingLink || !targetClaimId}
                className="rounded bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#09090B] disabled:opacity-40 cursor-pointer"
              >
                {savingLink ? 'Linking...' : 'Create Edge'}
              </button>
            </div>
          </form>
        )}

        {node.label === 'Document' && node.sourceType !== 'sample' && (
          <button
            type="button"
            onClick={() => onDeleteDocument(node.id)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-1.5 text-[11.5px] font-medium text-[#FCA5A5] hover:bg-[#EF4444]/20 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Remove Uploaded Paper</span>
          </button>
        )}

        {parentDoc && (
          <button
            type="button"
            onClick={() => onSelectNode(parentDoc)}
            className="w-full text-left rounded-md border border-white/[0.08] bg-[#09090B] hover:border-white/[0.18] px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] cursor-pointer"
          >
            <span className="truncate text-[#FAFAFA] font-medium">
              Source: {parentDoc.title}
            </span>
            <ExternalLink className="h-3 w-3 shrink-0 text-[#71717A]" strokeWidth={1.5} />
          </button>
        )}

        {node.label === 'Document' && (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A] mb-1.5">
              Abstract
            </div>
            <p className="text-[12px] leading-relaxed text-[#D4D4D8]">{node.abstract}</p>
          </div>
        )}

        {node.label === 'Concept' && (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A] mb-1.5">
              Definition
            </div>
            <p className="text-[12px] leading-relaxed text-[#E4E4E7]">{node.definition}</p>
          </div>
        )}

        {node.label === 'Chunk' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A]">
                Verbatim Excerpt (p.{node.pageNumber})
              </span>
              <button
                type="button"
                onClick={() => copyText(node.text)}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
              >
                {copiedQuote ? <Check className="h-3 w-3 text-[#22C55E]" /> : <Copy className="h-3 w-3" />}
                <span>{copiedQuote ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <blockquote className="border-l-2 border-white/[0.25] bg-[#09090B] rounded-r-md px-3 py-2.5 text-[12px] leading-relaxed text-[#E4E4E7]">
              "{node.text}"
            </blockquote>
          </div>
        )}

        {node.label === 'Claim' && (
          <>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A] mb-1.5">
                Normalized Claim
              </div>
              <p className="text-[12px] leading-relaxed text-[#E4E4E7]">{node.statement}</p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A]">
                  Verbatim Source Quote (p.{node.pageNumber})
                </span>
                <button
                  type="button"
                  onClick={() => copyText(node.verbatimQuote)}
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                >
                  {copiedQuote ? <Check className="h-3 w-3 text-[#22C55E]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedQuote ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <blockquote className="border-l-2 border-[#3B82F6] bg-[#09090B] rounded-r-md px-3 py-2.5 text-[12px] leading-relaxed text-[#E4E4E7]">
                "{node.verbatimQuote}"
              </blockquote>
            </div>
          </>
        )}

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A]">
              Graph Connections
            </span>
            <span className="font-mono text-[10.5px] text-[#71717A] tabular-nums">
              {connectedEdges.length}
            </span>
          </div>

          <div className="space-y-1.5">
            {connectedEdges.map((edge) => {
              const isOutgoing = edge.source === node.id;
              const otherId = isOutgoing ? edge.target : edge.source;
              const otherNode = nodeMap.get(otherId);
              if (!otherNode) return null;

              return (
                <button
                  key={edge.id}
                  type="button"
                  onClick={() => onSelectNode(otherNode)}
                  className="w-full text-left rounded-md border border-white/[0.07] bg-[#09090B] hover:border-white/[0.16] p-2.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`font-mono text-[9.5px] font-medium px-1.5 py-0.5 rounded border ${getEdgeStyle(
                        edge.type
                      )}`}
                    >
                      {isOutgoing ? `-> ${edge.type}` : `<- ${edge.type}`}
                    </span>
                    <span className="font-mono text-[9.5px] text-[#71717A]">
                      {otherNode.label}
                    </span>
                  </div>
                  <div className="text-[11.5px] font-medium text-[#FAFAFA] line-clamp-2">
                    {otherNode.title}
                  </div>
                  {edge.rationale && (
                    <div className="mt-1 text-[10.5px] text-[#A1A1AA] line-clamp-2">
                      {edge.rationale}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
